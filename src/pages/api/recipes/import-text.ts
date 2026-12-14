import type { APIRoute } from "astro";
import { generateObject } from "ai";
import { withChatModelFallback } from "../../../lib/ai";
import { toAiClientError } from "../../../lib/ai-errors";
import { requireUser } from "../../../lib/api-auth";
import { apiError, json, parseJsonBody } from "../../../lib/http";
import {
  resolveTagIds,
  resolveCollectionIds,
  getImportContext,
  buildImportRules,
  normalizeImportedIngredients,
} from "../../../lib/import-shared";
import { normalizeRecipeOutput, recipeOutputSchema } from "../../../lib/recipe-output";

export const POST: APIRoute = async ({ request, locals }) => {
  const auth = await requireUser(request, locals);
  if (!auth.ok) return auth.response;

  const body = await parseJsonBody<{ text?: unknown }>(request);
  if (!body.ok) return body.response;

  const text = body.data.text;
  if (!text || typeof text !== "string") {
    return apiError("Text required", 400);
  }

  const ctx = getImportContext(auth.user.id);
  const rules = buildImportRules(ctx);

  try {
    const { object } = await withChatModelFallback((model) =>
      generateObject({
        model,
        schema: recipeOutputSchema,
        prompt: `Extract a structured recipe from the following text.

${rules}

Text:
${text.slice(0, 10000)}${ctx.userInstruction}`,
      }),
    );
    const recipe = normalizeRecipeOutput(object);

    const tagIds = recipe.tags?.length ? resolveTagIds(recipe.tags) : [];
    const collectionIds = recipe.collections?.length
      ? resolveCollectionIds(recipe.collections, auth.user.id)
      : [];

    return json({
      ...recipe,
      ingredients: normalizeImportedIngredients(recipe.ingredients),
      tagIds,
      collectionIds,
    });
  } catch (err) {
    const normalized = toAiClientError(err);
    console.error("[recipes/import-text] AI request failed", {
      code: normalized.code,
      details: normalized.details,
    });

    return apiError(normalized.message, normalized.status, { code: normalized.code });
  }
};
