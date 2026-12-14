import type { APIRoute } from "astro";
import { requireUser } from "../../../lib/api-auth";
import { json, parseBody } from "../../../lib/http";
import { createRecipeForUser, normalizeRecipeCreateInput } from "../../../lib/recipe-create";
import { recipeSchema } from "../../../lib/validation";

export const POST: APIRoute = async ({ request, locals }) => {
  const auth = await requireUser(request, locals);
  if (!auth.ok) return auth.response;

  const body = await parseBody(request, recipeSchema);
  if (!body.ok) return body.response;

  const data = await normalizeRecipeCreateInput(body.data, auth.user.id);
  const recipe = createRecipeForUser(data, auth.user.id);

  return json(recipe, { status: 201 });
};
