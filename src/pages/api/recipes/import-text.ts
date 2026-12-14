import type { APIRoute } from "astro";
import { toAiClientError } from "../../../lib/ai-errors";
import { requireUser } from "../../../lib/api-auth";
import { apiError, json, parseJsonBody } from "../../../lib/http";
import { generateImportedRecipe } from "../../../lib/recipe-import";

export const POST: APIRoute = async ({ request, locals }) => {
  const auth = await requireUser(request, locals);
  if (!auth.ok) return auth.response;

  const body = await parseJsonBody<{ text?: unknown }>(request);
  if (!body.ok) return body.response;

  const text = body.data.text;
  if (!text || typeof text !== "string") {
    return apiError("Text required", 400);
  }

  try {
    const recipe = await generateImportedRecipe(auth.user.id, ({ rules, userInstruction }) => ({
      prompt: `Extract a structured recipe from the following text.

${rules}

Text:
${text.slice(0, 10000)}${userInstruction}`,
    }));

    return json(recipe);
  } catch (err) {
    const normalized = toAiClientError(err);
    console.error("[recipes/import-text] AI request failed", {
      code: normalized.code,
      details: normalized.details,
    });

    return apiError(normalized.message, normalized.status, { code: normalized.code });
  }
};
