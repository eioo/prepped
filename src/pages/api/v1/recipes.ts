import type { APIRoute } from "astro";
import { requireUser } from "../../../lib/api-auth";
import { apiError, json } from "../../../lib/http";
import {
  createRecipeForUser,
  normalizeRecipeCreateInput,
  RecipeEnhanceError,
} from "../../../lib/recipe-create";
import { apiRecipeCreateSchema } from "../../../lib/validation";

export const POST: APIRoute = async ({ request, locals }) => {
  const auth = await requireUser(request, locals);
  if (!auth.ok) return auth.response;

  let body: unknown;

  try {
    body = await request.json();
  } catch {
    return apiError("Invalid JSON body", 400);
  }

  const result = apiRecipeCreateSchema.safeParse(body);
  if (!result.success) {
    return json({ error: result.error.flatten(), issues: result.error.issues }, { status: 400 });
  }

  try {
    const data = await normalizeRecipeCreateInput(result.data, auth.user.id);
    const recipe = createRecipeForUser(data, auth.user.id);

    return json(recipe, { status: 201 });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not create recipe";
    const status = error instanceof RecipeEnhanceError ? error.status : 400;

    return apiError(message, status);
  }
};
