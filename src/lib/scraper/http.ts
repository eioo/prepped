import { fetchPublicHttpUrl } from "../url-safety";
import { ScrapeError } from "./types";

export const DEFAULT_BROWSER_UA =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36";

export const SCRAPE_FETCH_TIMEOUT_MS = 20_000;

export function fetchWithTimeout(
  input: string,
  init: RequestInit,
  timeoutMs = SCRAPE_FETCH_TIMEOUT_MS,
) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);

  return fetch(input, { ...init, signal: controller.signal }).finally(() => {
    clearTimeout(timeout);
  });
}

export function fetchPublicWithTimeout(
  input: string,
  init: RequestInit,
  timeoutMs = SCRAPE_FETCH_TIMEOUT_MS,
) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);

  return fetchPublicHttpUrl(input, { ...init, signal: controller.signal }).finally(() => {
    clearTimeout(timeout);
  });
}

export async function readResponseTextWithLimit(
  response: Response,
  maxBytes: number,
): Promise<string> {
  const reader = response.body?.getReader();
  if (!reader) {
    const fallback = await response.text();
    if (Buffer.byteLength(fallback, "utf8") > maxBytes) {
      throw new ScrapeError("Response body too large", "SCRAPE_FAILED");
    }
    return fallback;
  }

  const chunks: Uint8Array[] = [];
  let totalBytes = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (!value) continue;
    totalBytes += value.byteLength;
    if (totalBytes > maxBytes) {
      throw new ScrapeError("Response body too large", "SCRAPE_FAILED");
    }
    chunks.push(value);
  }

  const combined = new Uint8Array(totalBytes);
  let offset = 0;
  for (const chunk of chunks) {
    combined.set(chunk, offset);
    offset += chunk.byteLength;
  }

  return new TextDecoder().decode(combined);
}
