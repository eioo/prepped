import { Readability } from "@mozilla/readability";
import { JSDOM } from "jsdom";
import { ScrapeError, type ScrapeResult } from "./types";

function isChallengePage(html: string): boolean {
  const lower = html.toLowerCase();
  const markers = [
    "just a moment...",
    "checking your browser",
    "enable javascript and cookies to continue",
    "access denied",
    "reference #",
    "sec-if-cpt-container",
    "powered and protected by",
    "cdn-cgi/challenge-platform",
    "verifies you are not a bot",
  ];
  return markers.some((marker) => lower.includes(marker));
}

function asStringArray(value: unknown): string[] {
  if (Array.isArray(value)) {
    return value.map((v) => (typeof v === "string" ? v.trim() : "")).filter(Boolean);
  }
  if (typeof value === "string" && value.trim()) {
    return [value.trim()];
  }
  return [];
}

function getRecipeNodes(input: unknown): Record<string, unknown>[] {
  const nodes: Record<string, unknown>[] = [];

  const visit = (value: unknown) => {
    if (!value) return;
    if (Array.isArray(value)) {
      value.forEach(visit);
      return;
    }
    if (typeof value !== "object") return;

    const obj = value as Record<string, unknown>;
    const typeValue = obj["@type"];
    const types = Array.isArray(typeValue) ? typeValue : [typeValue];
    if (types.some((t) => typeof t === "string" && t.toLowerCase() === "recipe")) {
      nodes.push(obj);
    }

    if (obj["@graph"]) {
      visit(obj["@graph"]);
    }
  };

  visit(input);
  return nodes;
}

function recipeInstructionsToStrings(value: unknown): string[] {
  if (!value) return [];
  if (Array.isArray(value)) {
    return value.flatMap(recipeInstructionsToStrings).filter(Boolean);
  }
  if (typeof value === "string") {
    const trimmed = value.trim();
    return trimmed ? [trimmed] : [];
  }
  if (typeof value !== "object") return [];

  const obj = value as Record<string, unknown>;
  const text = typeof obj.text === "string" ? obj.text.trim() : "";
  if (text) return [text];

  if (obj.itemListElement) {
    return recipeInstructionsToStrings(obj.itemListElement);
  }
  return [];
}

function extractStructuredRecipeContent(doc: Document): { title: string | null; content: string } {
  const scripts = Array.from(doc.querySelectorAll('script[type="application/ld+json"]'));
  const recipes: Record<string, unknown>[] = [];

  for (const script of scripts) {
    const raw = script.textContent?.trim();
    if (!raw) continue;
    try {
      const parsed = JSON.parse(raw);
      recipes.push(...getRecipeNodes(parsed));
    } catch {
      // Ignore invalid JSON-LD.
    }
  }

  if (recipes.length === 0) {
    return { title: null, content: "" };
  }

  const recipe = recipes[0];
  const recipeTitle = typeof recipe.name === "string" ? recipe.name.trim() : "";
  const recipeDescription = typeof recipe.description === "string" ? recipe.description.trim() : "";
  const recipeYield = typeof recipe.recipeYield === "string" ? recipe.recipeYield.trim() : "";
  const ingredients = asStringArray(recipe.recipeIngredient).slice(0, 120);
  const instructions = recipeInstructionsToStrings(recipe.recipeInstructions).slice(0, 80);

  const lines: string[] = [];
  if (recipeTitle) lines.push(`Structured title: ${recipeTitle}`);
  if (recipeDescription) lines.push(`Structured description: ${recipeDescription}`);
  if (recipeYield) lines.push(`Structured yield: ${recipeYield}`);
  if (ingredients.length > 0) {
    lines.push("Structured ingredients:");
    for (const ingredient of ingredients) {
      lines.push(`- ${ingredient}`);
    }
  }
  if (instructions.length > 0) {
    lines.push("Structured instructions:");
    for (let index = 0; index < instructions.length; index += 1) {
      lines.push(`${index + 1}. ${instructions[index]}`);
    }
  }

  return {
    title: recipeTitle || null,
    content: lines.join("\n").trim(),
  };
}

function extractVideoUrl(doc: Document, html: string): string | null {
  const youtubePatterns = [
    ...Array.from(doc.querySelectorAll('iframe[src*="youtube.com"], iframe[src*="youtu.be"]')).map(
      (el) => el.getAttribute("src"),
    ),
    ...Array.from(doc.querySelectorAll("[data-video-url], [data-src]"))
      .map((el) => el.getAttribute("data-video-url") || el.getAttribute("data-src"))
      .filter((s) => s && (s.includes("youtube.com") || s.includes("youtu.be"))),
  ];

  const ytMatch = html.match(
    /(?:https?:\/\/)?(?:www\.)?(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/embed\/)([a-zA-Z0-9_-]{11})/,
  );

  if (youtubePatterns.length > 0 && youtubePatterns[0]) {
    const src = youtubePatterns[0];
    const idMatch = src.match(/(?:embed\/|v=|youtu\.be\/)([a-zA-Z0-9_-]{11})/);
    if (idMatch) {
      return `https://www.youtube.com/watch?v=${idMatch[1]}`;
    }
  }

  if (ytMatch) {
    return `https://www.youtube.com/watch?v=${ytMatch[1]}`;
  }

  return null;
}

function extractImageUrl(doc: Document): string | null {
  const ogImage = doc.querySelector('meta[property="og:image"]');
  if (ogImage?.getAttribute("content")) {
    return ogImage.getAttribute("content");
  }

  const twitterImage = doc.querySelector('meta[name="twitter:image"]');
  if (twitterImage?.getAttribute("content")) {
    return twitterImage.getAttribute("content");
  }

  return null;
}

function normalizeForComparison(value: string): string {
  return value.replace(/\s+/g, " ").trim().toLowerCase();
}

function mergeContentParts(parts: string[]): string {
  const merged: string[] = [];

  for (const part of parts) {
    const trimmed = part.trim();
    if (!trimmed) continue;

    const normalized = normalizeForComparison(trimmed);
    const alreadyCovered = merged.some((existing) => {
      const normalizedExisting = normalizeForComparison(existing);
      return normalizedExisting.includes(normalized) || normalized.includes(normalizedExisting);
    });

    if (!alreadyCovered) {
      merged.push(trimmed);
    }
  }

  return merged.join("\n\n");
}

export function stripHtmlToText(html: string): string {
  return JSDOM.fragment(html).textContent?.replace(/\s+/g, " ").trim() || "";
}

export function parseHtml(url: string, html: string, supplementalContent = ""): ScrapeResult {
  if (isChallengePage(html)) {
    throw new ScrapeError("Page returned anti-bot challenge", "SCRAPE_BLOCKED");
  }

  const dom = new JSDOM(html, { url });
  const doc = dom.window.document;

  const structured = extractStructuredRecipeContent(doc);
  const reader = new Readability(doc);
  const article = reader.parse();

  if (article && isChallengePage(article.textContent || "")) {
    throw new ScrapeError("Parsed content indicates anti-bot challenge", "SCRAPE_BLOCKED");
  }

  const articleText = article?.textContent?.trim() || "";
  const contentParts = [
    structured.content,
    articleText,
    articleText.length < 600 ? supplementalContent : "",
  ].filter((part) => part.length > 0);
  const mergedContent = mergeContentParts(contentParts);

  if (!mergedContent) {
    throw new ScrapeError("Could not parse page content", "SCRAPE_PARSE_FAILED");
  }

  return {
    title: article?.title || structured.title || doc.title || "Imported recipe",
    content: mergedContent,
    imageUrl: extractImageUrl(doc),
    videoUrl: extractVideoUrl(doc, html),
  };
}
