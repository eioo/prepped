import type { APIRoute } from "astro";
import { generateObject } from "ai";
import { withChatModelFallback } from "../../../lib/ai";
import { toAiClientError } from "../../../lib/ai-errors";
import { requireUser } from "../../../lib/api-auth";
import { apiError, json, parseJsonBody } from "../../../lib/http";
import { downloadAndSaveImage } from "../../../lib/images";
import {
  buildImportRules,
  getImportContext,
  normalizeImportedIngredients,
  resolveCollectionIds,
  resolveTagIds,
} from "../../../lib/import-shared";
import { normalizeRecipeOutput, recipeOutputSchema } from "../../../lib/recipe-output";
import { scrapeUrl, ScrapeError, type ScrapeMode } from "../../../lib/scraper";
import { assertPublicHttpUrl, UnsafeUrlError } from "../../../lib/url-safety";

type ImportMode = ScrapeMode | "auto";

function nextModeFor(currentMode: ImportMode): ScrapeMode | undefined {
  if (currentMode === "direct") return "browser";
  if (currentMode === "browser") return "browser-advanced";
  return undefined;
}

function canAutoRetry(err: ScrapeError): boolean {
  return (
    err.code === "SCRAPE_BLOCKED" ||
    err.code === "SCRAPE_PARSE_FAILED" ||
    err.code === "SCRAPE_FAILED"
  );
}

async function scrapeWithMode(url: string, mode: ImportMode) {
  if (mode !== "auto") {
    return scrapeUrl(url, mode);
  }

  const sequence: ScrapeMode[] = ["direct", "browser", "browser-advanced"];
  let lastError: ScrapeError | null = null;

  for (const stage of sequence) {
    try {
      return await scrapeUrl(url, stage);
    } catch (err) {
      if (err instanceof ScrapeError) {
        lastError = err;
        const isLastStage = stage === "browser-advanced";
        if (!isLastStage && canAutoRetry(err)) {
          continue;
        }
      }
      throw err;
    }
  }

  throw lastError || new ScrapeError("Could not read page content", "SCRAPE_FAILED");
}

export const POST: APIRoute = async ({ request, locals }) => {
  const auth = await requireUser(request, locals);
  if (!auth.ok) return auth.response;

  const body = await parseJsonBody<{ url?: unknown; mode?: unknown }>(request);
  if (!body.ok) return body.response;

  const url = typeof body.data.url === "string" ? body.data.url : "";
  const rawMode = body.data.mode;
  const mode: ImportMode = rawMode === undefined ? "auto" : (rawMode as ImportMode);

  if (!url || typeof url !== "string") {
    return apiError("URL required", 400);
  }

  if (!["direct", "browser", "browser-advanced", "auto"].includes(mode)) {
    return apiError("Invalid mode", 400);
  }

  let normalizedUrl: string;
  try {
    normalizedUrl = (await assertPublicHttpUrl(url)).toString();
  } catch (err) {
    if (err instanceof UnsafeUrlError) {
      return apiError(err.message, 400, { code: err.code });
    }
    return apiError("Invalid URL", 400);
  }

  const ctx = getImportContext(auth.user.id);
  const rules = buildImportRules(ctx);

  try {
    const { title, content, imageUrl, videoUrl } = await scrapeWithMode(normalizedUrl, mode);

    const { object } = await withChatModelFallback((model) =>
      generateObject({
        model,
        schema: recipeOutputSchema,
        prompt: `Extract a structured recipe from the following web page content.

${rules}

Page title: ${title}

Content:
${content.slice(0, 10000)}${ctx.userInstruction}`,
      }),
    );
    const recipe = normalizeRecipeOutput(object);

    const tagIds = recipe.tags?.length ? resolveTagIds(recipe.tags) : [];
    const collectionIds = recipe.collections?.length
      ? resolveCollectionIds(recipe.collections, auth.user.id)
      : [];

    const normalizedIngredients = normalizeImportedIngredients(recipe.ingredients);

    let localImageUrl: string | undefined;
    if (imageUrl) {
      try {
        const { full } = await downloadAndSaveImage(imageUrl, "recipes");
        localImageUrl = full;
      } catch (err) {
        if (err instanceof UnsafeUrlError) {
          localImageUrl = undefined;
        } else {
          localImageUrl = imageUrl;
        }
      }
    }

    return json({
      ...recipe,
      ingredients: normalizedIngredients,
      tagIds,
      collectionIds,
      sourceUrl: normalizedUrl,
      imageUrl: localImageUrl,
      videoUrl: videoUrl || undefined,
    });
  } catch (err) {
    if (err instanceof UnsafeUrlError) {
      return apiError(err.message, 400, { code: err.code });
    }

    if (err instanceof ScrapeError) {
      console.error("[recipes/import] Scrape failed", { code: err.code, message: err.message });
      const nextMode = nextModeFor(mode);
      const message =
        err.code === "SCRAPE_BLOCKED"
          ? "This website blocks automated access. Try copying the recipe text and using paste import instead."
          : err.code === "SCRAPE_CONFIG_MISSING"
            ? "Browser rendering fallback is not configured on the server."
            : `Could not read the page: ${err.message}`;
      return apiError(message, 422, {
        code: err.code,
        ...(err.code === "SCRAPE_BLOCKED" && nextMode ? { nextMode } : {}),
      });
    }

    const normalized = toAiClientError(err);
    console.error("[recipes/import] AI request failed", {
      code: normalized.code,
      details: normalized.details,
    });

    return apiError(normalized.message, normalized.status, { code: normalized.code });
  }
};
