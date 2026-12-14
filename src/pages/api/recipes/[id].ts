import type { APIRoute } from "astro";
import { and, eq, ne } from "drizzle-orm";
import { requireUser } from "../../../lib/api-auth";
import { db } from "../../../lib/db";
import { apiError, json, notFound, parseBody } from "../../../lib/http";
import { canModifyRecipe } from "../../../lib/recipe-access";
import { recipeTags, recipeCollections, recipes } from "../../../lib/schema";
import { scheduleRecipeFlow } from "../../../lib/recipe-flow-service";
import { slugify } from "../../../lib/slugify";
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
  let slug = slugify(data.title);

  // Ensure unique slug within this user's recipes (excluding current recipe)
  const existing = db
    .select()
    .from(recipes)
    .where(and(eq(recipes.slug, slug), eq(recipes.createdBy, auth.user.id), ne(recipes.id, id)))
    .get();
  if (existing) {
    slug = `${slug}-${Date.now()}`;
  }

  const tagIds = [...new Set(data.tagIds || [])];
  const collectionIds = [...new Set(data.collectionIds || [])];

  const updated = db.transaction((tx) => {
    const updatedRecipe = tx
      .update(recipes)
      .set({
        title: data.title,
        slug,
        description: data.description || null,
        ingredients: data.ingredients,
        cookingSupplies: data.cookingSupplies || null,
        steps: data.steps,
        servings: data.servings || null,
        prepTime: data.prepTime || null,
        cookTime: data.cookTime || null,
        difficulty: data.difficulty || null,
        imageUrl: data.imageUrl || null,
        imageProvider: data.imageProvider || null,
        imageAuthorName: data.imageAuthorName || null,
        imageAuthorUrl: data.imageAuthorUrl || null,
        imageSourceUrl: data.imageSourceUrl || null,
        sourceUrl: data.sourceUrl || null,
        videoUrl: data.videoUrl || null,
        notes: data.notes || null,
        isPublished: data.isPublished ?? true,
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

  scheduleRecipeFlow(updated.id);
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
