import type { APIRoute } from "astro";
import { eq } from "drizzle-orm";
import { requireUser } from "../../../lib/api-auth";
import { db } from "../../../lib/db";
import { apiError, json, notFound, parseBody } from "../../../lib/http";
import { canModifyRecipe } from "../../../lib/recipe-access";
import { recipeContentValues, uniqueRecipeSlug } from "../../../lib/recipe-store";
import { recipeTags, recipeCollections, recipes } from "../../../lib/schema";
import { flowViewerFor, scheduleRecipeFlow } from "../../../lib/recipe-flow-service";
import { recipeSchema } from "../../../lib/validation";

export const PUT: APIRoute = async ({ params, request, locals }) => {
  const auth = await requireUser(request, locals);
  if (!auth.ok) return auth.response;

  const id = Number(params.id);
  if (isNaN(id)) {
    return apiError("Invalid ID", 400);
  }

  // Verify ownership
  const recipe = db.select().from(recipes).where(eq(recipes.id, id)).get();
  if (!recipe) {
    return notFound("Recipe not found");
  }
  if (!canModifyRecipe(recipe, auth.user.id)) {
    return apiError("Forbidden", 403);
  }

  const body = await parseBody(request, recipeSchema);
  if (!body.ok) return body.response;

  const data = body.data;
  const slug = uniqueRecipeSlug(data.title, auth.user.id, id);

  const tagIds = [...new Set(data.tagIds || [])];
  const collectionIds = [...new Set(data.collectionIds || [])];

  const updated = db.transaction((tx) => {
    const updatedRecipe = tx
      .update(recipes)
      .set({
        ...recipeContentValues(data),
        slug,
        updatedAt: new Date(),
      })
      .where(eq(recipes.id, id))
      .returning()
      .get();

    tx.delete(recipeTags).where(eq(recipeTags.recipeId, id)).run();
    if (tagIds.length > 0) {
      tx.insert(recipeTags)
        .values(tagIds.map((tagId) => ({ recipeId: id, tagId })))
        .run();
    }

    tx.delete(recipeCollections).where(eq(recipeCollections.recipeId, id)).run();
    if (collectionIds.length > 0) {
      tx.insert(recipeCollections)
        .values(collectionIds.map((collectionId) => ({ recipeId: id, collectionId })))
        .run();
    }

    return updatedRecipe;
  });

  scheduleRecipeFlow(updated.id, flowViewerFor(auth.user.id));
  return json(updated);
};

export const POST: APIRoute = async ({ params, request, locals }) => {
  const auth = await requireUser(request, locals);
  if (!auth.ok) return auth.response;

  const id = Number(params.id);
  if (isNaN(id)) {
    return apiError("Invalid ID", 400);
  }

  // Verify ownership
  const recipe = db.select().from(recipes).where(eq(recipes.id, id)).get();
  if (!recipe) {
    return new Response(null, { status: 204 });
  }
  if (!canModifyRecipe(recipe, auth.user.id)) {
    return apiError("Forbidden", 403);
  }

  db.delete(recipes).where(eq(recipes.id, id)).run();

  return new Response(null, { status: 204 });
};
