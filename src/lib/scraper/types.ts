export class ScrapeError extends Error {
  code: "SCRAPE_BLOCKED" | "SCRAPE_FAILED" | "SCRAPE_PARSE_FAILED" | "SCRAPE_CONFIG_MISSING";

  constructor(message: string, code: ScrapeError["code"]) {
    super(message);
    this.name = "ScrapeError";
    this.code = code;
  }
}

export interface ScrapeResult {
  title: string;
  content: string;
  imageUrl: string | null;
  videoUrl: string | null;
}

export type ScrapeMode = "direct" | "browser" | "browser-advanced";

export type CloudflareMode = Exclude<ScrapeMode, "direct">;

export interface HtmlFetchResult {
  html: string;
  supplementalContent?: string;
}
