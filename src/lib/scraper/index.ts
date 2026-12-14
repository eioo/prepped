import { assertPublicHttpUrl } from "../url-safety";
import {
  buildSyntheticHtmlFromSupplementalContent,
  fetchCloudflareHtml,
  fetchCloudflareSupplementalContent,
} from "./cloudflare";
import { parseHtml } from "./html";
import { DEFAULT_BROWSER_UA, fetchPublicWithTimeout, readResponseTextWithLimit } from "./http";
import { scrapePlatform } from "./platforms";
import { ScrapeError, type HtmlFetchResult, type ScrapeMode } from "./types";

export { ScrapeError } from "./types";
export type { ScrapeMode, ScrapeResult } from "./types";

const MAX_HTML_BYTES = 2 * 1024 * 1024;

async function fetchDirectHtml(url: string): Promise<HtmlFetchResult> {
  let response: Response;
  try {
    response = await fetchPublicWithTimeout(url, {
      headers: {
        "User-Agent": DEFAULT_BROWSER_UA,
      },
    });
  } catch (error) {
    if (error instanceof Error && error.name === "AbortError") {
      throw new ScrapeError("Timed out while fetching URL", "SCRAPE_FAILED");
    }
    throw new ScrapeError("Failed to fetch URL", "SCRAPE_FAILED");
  }

  if (response.status === 403 || response.status === 503) {
    throw new ScrapeError(`Website blocked the request (${response.status})`, "SCRAPE_BLOCKED");
  }

  if (!response.ok) {
    throw new ScrapeError(`Failed to fetch URL: ${response.status}`, "SCRAPE_FAILED");
  }

  return {
    html: await readResponseTextWithLimit(response, MAX_HTML_BYTES),
  };
}

async function fetchHtml(url: string, mode: ScrapeMode): Promise<HtmlFetchResult> {
  if (mode === "direct") {
    return fetchDirectHtml(url);
  }

  try {
    return await fetchCloudflareHtml(url, mode);
  } catch (error) {
    if (mode !== "browser-advanced" || !(error instanceof ScrapeError)) {
      throw error;
    }

    const supplementalContent = await fetchCloudflareSupplementalContent(url);
    if (!supplementalContent) {
      throw error;
    }
    return {
      html: buildSyntheticHtmlFromSupplementalContent(url, supplementalContent),
      supplementalContent,
    };
  }
}

/**
 * The only scraper interface callers need: a public URL in, a recipe-shaped
 * result out. Platform adapters and the render fallback stay behind it.
 */
export async function scrapeUrl(url: string, mode: ScrapeMode = "direct") {
  const safeUrl = (await assertPublicHttpUrl(url)).toString();

  const platformResult = await scrapePlatform(safeUrl);
  if (platformResult) return platformResult;

  const { html, supplementalContent } = await fetchHtml(safeUrl, mode);
  return parseHtml(safeUrl, html, supplementalContent);
}
