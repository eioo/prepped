import { JSDOM } from "jsdom";
import { DEFAULT_BROWSER_UA, fetchWithTimeout } from "./http";
import { ScrapeError, type ScrapeResult } from "./types";

interface TikTokOEmbedResponse {
  title?: unknown;
  author_name?: unknown;
  thumbnail_url?: unknown;
  html?: unknown;
}

export function isInstagramUrl(url: string): boolean {
  return /^https?:\/\/(www\.)?instagram\.com\/(p|reel)\//.test(url);
}

export function isTikTokUrl(url: string): boolean {
  try {
    const hostname = new URL(url).hostname.toLowerCase();
    return hostname === "tiktok.com" || hostname.endsWith(".tiktok.com");
  } catch {
    return false;
  }
}

function getTikTokOEmbedVideoUrl(html: unknown): string | null {
  if (typeof html !== "string" || !html.trim()) {
    return null;
  }

  const fragment = JSDOM.fragment(html);
  const cite = fragment.querySelector("blockquote[cite]")?.getAttribute("cite");
  if (cite && isTikTokUrl(cite)) {
    return cite;
  }

  const matchedUrl = html.match(/https:\/\/www\.tiktok\.com\/@[^\s"'<>?]+\/(?:video|photo)\/\d+/);
  if (matchedUrl?.[0] && isTikTokUrl(matchedUrl[0])) {
    return matchedUrl[0];
  }

  return null;
}

async function scrapeInstagram(url: string): Promise<ScrapeResult> {
  const oembedUrl = `https://i.instagram.com/api/v1/oembed/?url=${encodeURIComponent(url)}`;
  const response = await fetch(oembedUrl, {
    headers: { "User-Agent": "Mozilla/5.0" },
  });

  if (!response.ok) {
    throw new Error(`Instagram oEmbed failed: ${response.status}`);
  }

  const data = await response.json();
  const caption: string = data.title || "";
  const author: string = data.author_name || "";

  return {
    title: caption.split("\n")[0].trim() || `Recipe by ${author}`,
    content: caption,
    imageUrl: data.thumbnail_url || null,
    videoUrl: url,
  };
}

async function scrapeTikTok(url: string): Promise<ScrapeResult> {
  const oembedUrl = `https://www.tiktok.com/oembed?url=${encodeURIComponent(url)}`;
  const response = await fetchWithTimeout(oembedUrl, {
    headers: {
      Accept: "application/json",
      "User-Agent": DEFAULT_BROWSER_UA,
    },
  });

  if (!response.ok) {
    throw new ScrapeError(`TikTok oEmbed failed: ${response.status}`, "SCRAPE_FAILED");
  }

  let data: TikTokOEmbedResponse;
  try {
    data = (await response.json()) as TikTokOEmbedResponse;
  } catch {
    throw new ScrapeError("TikTok oEmbed returned invalid JSON", "SCRAPE_PARSE_FAILED");
  }

  const caption = typeof data.title === "string" ? data.title.trim() : "";
  const author = typeof data.author_name === "string" ? data.author_name.trim() : "";
  const thumbnailUrl = typeof data.thumbnail_url === "string" ? data.thumbnail_url : null;
  const videoUrl = getTikTokOEmbedVideoUrl(data.html) || url;

  return {
    title: caption.split("\n")[0].trim() || `Recipe by ${author}`,
    content: caption,
    imageUrl: thumbnailUrl,
    videoUrl,
  };
}

export async function scrapePlatform(url: string): Promise<ScrapeResult | null> {
  if (isInstagramUrl(url)) return scrapeInstagram(url);
  if (isTikTokUrl(url)) return scrapeTikTok(url);
  return null;
}
