import { stripHtmlToText } from "./html";
import { DEFAULT_BROWSER_UA, fetchWithTimeout, readResponseTextWithLimit } from "./http";
import { ScrapeError, type CloudflareMode, type HtmlFetchResult } from "./types";

interface CloudflareApiError {
  code?: number | string;
  message?: string;
}

interface CloudflareApiEnvelope<T> {
  success?: boolean;
  result?: T;
  errors?: CloudflareApiError[];
}

interface CloudflareScrapeNode {
  text?: string;
  html?: string;
}

interface CloudflareScrapeGroup {
  selector?: string;
  results?: CloudflareScrapeNode[];
}

const DEFAULT_CLOUDFLARE_API_BASE_URL = "https://api.cloudflare.com/client/v4";
const BROWSER_RENDER_TIMEOUT_MS = 30_000;
const BROWSER_RENDER_ADVANCED_TIMEOUT_MS = 45_000;
const MAX_CLOUDFLARE_RESPONSE_BYTES = 4 * 1024 * 1024;
const MAX_SUPPLEMENTAL_CONTENT_CHARS = 12_000;
const DEFAULT_CLOUDFLARE_BROWSER_RUN_MIN_INTERVAL_MS = 10_000;
const CLOUDFLARE_SCRAPE_SELECTORS = [
  "h1",
  "main",
  "article",
  "[itemtype*='Recipe']",
  "[class*='recipe']",
  "[id*='recipe']",
  ".wprm-recipe-container",
  ".tasty-recipes",
  ".recipe-card",
  ".entry-content",
  ".post-content",
];

let cloudflareQuickActionQueue: Promise<void> = Promise.resolve();
let nextCloudflareQuickActionAt = 0;

function getCloudflareToken(): string {
  const token = (
    import.meta.env.CLOUDFLARE_API_TOKEN ||
    process.env.CLOUDFLARE_API_TOKEN ||
    ""
  ).trim();
  if (!token) {
    throw new ScrapeError(
      "Cloudflare Browser Run fallback is not configured (CLOUDFLARE_API_TOKEN missing).",
      "SCRAPE_CONFIG_MISSING",
    );
  }
  return token;
}

function getCloudflareAccountId(): string {
  const accountId = (
    import.meta.env.CLOUDFLARE_ACCOUNT_ID ||
    process.env.CLOUDFLARE_ACCOUNT_ID ||
    ""
  ).trim();
  if (!accountId) {
    throw new ScrapeError(
      "Cloudflare Browser Run fallback is not configured (CLOUDFLARE_ACCOUNT_ID missing).",
      "SCRAPE_CONFIG_MISSING",
    );
  }
  return accountId;
}

function cloudflareErrorMessage(payload: unknown): string {
  if (!payload || typeof payload !== "object") {
    return "Cloudflare API returned an unknown error";
  }

  const rawErrors = (payload as CloudflareApiEnvelope<unknown>).errors;
  const errors: CloudflareApiError[] = Array.isArray(rawErrors) ? rawErrors : [];
  const messages = errors
    .map((error) => {
      if (!error) return "";
      if (error.code && error.message) return `${error.code}: ${error.message}`;
      return error.message || "";
    })
    .filter(Boolean);

  return messages.join("; ") || "Cloudflare API returned an unknown error";
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function getCloudflareBrowserRunMinIntervalMs(): number {
  const rawValue = (
    import.meta.env.CLOUDFLARE_BROWSER_RUN_MIN_INTERVAL_MS ||
    process.env.CLOUDFLARE_BROWSER_RUN_MIN_INTERVAL_MS ||
    ""
  ).trim();

  if (!rawValue) {
    return DEFAULT_CLOUDFLARE_BROWSER_RUN_MIN_INTERVAL_MS;
  }

  const parsed = Number(rawValue);
  if (!Number.isFinite(parsed) || parsed < 0) {
    return DEFAULT_CLOUDFLARE_BROWSER_RUN_MIN_INTERVAL_MS;
  }

  return parsed;
}

async function waitForCloudflareQuickActionSlot(): Promise<void> {
  const minIntervalMs = getCloudflareBrowserRunMinIntervalMs();
  if (minIntervalMs <= 0) {
    return;
  }

  let releaseQueue!: () => void;
  const previousQueue = cloudflareQuickActionQueue;
  cloudflareQuickActionQueue = new Promise((resolve) => {
    releaseQueue = resolve;
  });

  await previousQueue;

  try {
    const waitMs = Math.max(0, nextCloudflareQuickActionAt - Date.now());
    if (waitMs > 0) {
      await sleep(waitMs);
    }
    nextCloudflareQuickActionAt = Date.now() + minIntervalMs;
  } finally {
    releaseQueue();
  }
}

async function requestCloudflareQuickAction<T>(
  action: "content" | "scrape",
  body: Record<string, unknown>,
  timeoutMs: number,
): Promise<T> {
  await waitForCloudflareQuickActionSlot();

  const token = getCloudflareToken();
  const accountId = getCloudflareAccountId();
  const apiUrl = new URL(
    `accounts/${accountId}/browser-rendering/${action}`,
    `${DEFAULT_CLOUDFLARE_API_BASE_URL}/`,
  );
  apiUrl.searchParams.set("cacheTTL", "0");

  let response: Response;
  try {
    response = await fetchWithTimeout(
      apiUrl.toString(),
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(body),
      },
      timeoutMs,
    );
  } catch (error) {
    if (error instanceof Error && error.name === "AbortError") {
      throw new ScrapeError("Timed out while rendering the page", "SCRAPE_FAILED");
    }
    throw new ScrapeError("Cloudflare Browser Run request failed", "SCRAPE_FAILED");
  }

  const responseText = await readResponseTextWithLimit(response, MAX_CLOUDFLARE_RESPONSE_BYTES);

  let payload: CloudflareApiEnvelope<T> | null = null;
  try {
    payload = JSON.parse(responseText) as CloudflareApiEnvelope<T>;
  } catch {
    payload = null;
  }

  if (!response.ok) {
    throw new ScrapeError(
      `Cloudflare Browser Run request failed: ${payload ? cloudflareErrorMessage(payload) : response.status}`,
      "SCRAPE_FAILED",
    );
  }

  if (!payload || payload.success === false || payload.result === undefined) {
    throw new ScrapeError(cloudflareErrorMessage(payload), "SCRAPE_FAILED");
  }

  return payload.result;
}

function buildSupplementalContent(groups: CloudflareScrapeGroup[]): string {
  const pieces: string[] = [];
  const seen = new Set<string>();

  for (const group of groups) {
    const results = Array.isArray(group.results) ? group.results.slice(0, 4) : [];
    for (const result of results) {
      const text =
        typeof result.text === "string" && result.text.trim()
          ? result.text.trim()
          : typeof result.html === "string" && result.html.trim()
            ? stripHtmlToText(result.html)
            : "";

      if (!text) continue;

      const normalized = text.replace(/\s+/g, " ").trim().toLowerCase();
      if (!normalized || seen.has(normalized)) continue;
      seen.add(normalized);
      pieces.push(text);

      if (pieces.join("\n\n").length >= MAX_SUPPLEMENTAL_CONTENT_CHARS) {
        return pieces.join("\n\n").slice(0, MAX_SUPPLEMENTAL_CONTENT_CHARS);
      }
    }
  }

  return pieces.join("\n\n");
}

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function buildSyntheticHtmlFromSupplemental(url: string, supplementalContent: string): string {
  const title = supplementalContent.split("\n").find((line) => line.trim()) || "Imported recipe";
  const paragraphs = supplementalContent
    .split(/\n{2,}/)
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part) => `<p>${escapeHtml(part)}</p>`)
    .join("\n");

  return `<!doctype html>
<html>
  <head>
    <meta charset="utf-8" />
    <title>${escapeHtml(title)}</title>
    <link rel="canonical" href="${escapeHtml(url)}" />
  </head>
  <body>
    <article>
      <h1>${escapeHtml(title)}</h1>
      ${paragraphs}
    </article>
  </body>
</html>`;
}

export async function fetchCloudflareHtml(
  url: string,
  mode: CloudflareMode,
): Promise<HtmlFetchResult> {
  const timeoutMs =
    mode === "browser-advanced" ? BROWSER_RENDER_ADVANCED_TIMEOUT_MS : BROWSER_RENDER_TIMEOUT_MS;
  const body: Record<string, unknown> = {
    url,
    userAgent: DEFAULT_BROWSER_UA,
  };

  if (mode === "browser-advanced") {
    body.gotoOptions = { waitUntil: "networkidle0" };
  }

  const html = await requestCloudflareQuickAction<string>("content", body, timeoutMs);
  if (typeof html !== "string" || !html.trim()) {
    throw new ScrapeError("Cloudflare Browser Run returned empty HTML", "SCRAPE_FAILED");
  }

  if (mode !== "browser-advanced") {
    return { html };
  }

  try {
    const groups = await requestCloudflareQuickAction<CloudflareScrapeGroup[]>(
      "scrape",
      {
        ...body,
        elements: CLOUDFLARE_SCRAPE_SELECTORS.map((selector) => ({ selector })),
      },
      timeoutMs,
    );
    return {
      html,
      supplementalContent: Array.isArray(groups) ? buildSupplementalContent(groups) : "",
    };
  } catch (error) {
    if (error instanceof ScrapeError) {
      return { html };
    }
    throw error;
  }
}

export async function fetchCloudflareSupplementalContent(url: string): Promise<string> {
  const groups = await requestCloudflareQuickAction<CloudflareScrapeGroup[]>(
    "scrape",
    {
      url,
      userAgent: DEFAULT_BROWSER_UA,
      gotoOptions: { waitUntil: "networkidle0" },
      elements: CLOUDFLARE_SCRAPE_SELECTORS.map((selector) => ({ selector })),
    },
    BROWSER_RENDER_ADVANCED_TIMEOUT_MS,
  );
  return Array.isArray(groups) ? buildSupplementalContent(groups) : "";
}

export function buildSyntheticHtmlFromSupplementalContent(
  url: string,
  supplementalContent: string,
): string {
  return buildSyntheticHtmlFromSupplemental(url, supplementalContent);
}
