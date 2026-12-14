import type { APIRoute } from "astro";
import { and, asc, eq, inArray } from "drizzle-orm";
import { requireUser } from "../../../lib/api-auth";
import { db } from "../../../lib/db";
import { json, notFound, parseBody } from "../../../lib/http";
import { canReadRecipe } from "../../../lib/recipe-access";
import { recipes, recipeTags, recipeCollections, collections } from "../../../lib/schema";
import { scheduleRecipeFlow } from "../../../lib/recipe-flow-service";
import { slugify } from "../../../lib/slugify";
import { copyRecipeSchema } from "../../../lib/validation";

export const POST: APIRoute = async ({ request, locals }) => {
  const auth = await requireUser(request, locals);
  if (!auth.ok) return auth.response;
  const user = auth.user;

  const body = await parseBody(request, copyRecipeSchema);
  if (!body.ok) return body.response;

  const { recipeId, collectionIds } = body.data;

  // Get the source recipe
  const source = db.select().from(recipes).where(eq(recipes.id, recipeId)).get();
  if (!source || !canReadRecipe(source, user.id)) {
    return notFound("Recipe not found");
  }

  // Generate slug scoped to user
  let slug = slugify(source.title);
  const existing = db
    .select()
    .from(recipes)
    .where(and(eq(recipes.slug, slug), eq(recipes.createdBy, user.id)))
    .get();
  if (existing) {
    slug = `${slug}-${Date.now()}`;
  }

  // Copy tags (tags are global)
  const sourceTagIds = db
    .select({ tagId: recipeTags.tagId })
    .from(recipeTags)
    .where(eq(recipeTags.recipeId, recipeId))
    .all()
    .map((row) => row.tagId);

  // Assign to user's selected collections, with a fallback to the first collection
  const collectionIdsToUse = [...new Set(collectionIds || [])];
  if (collectionIdsToUse.length === 0) {
    const defaultCollection = db
      .select({ id: collections.id })
      .from(collections)
      .where(eq(collections.createdBy, user.id))
      .orderBy(asc(collections.sortOrder), asc(collections.id))
      .get();
    if (defaultCollection) {
      collectionIdsToUse.push(defaultCollection.id);
    }
  }

  const copy = db.transaction((tx) => {
    const created = tx
      .insert(recipes)
      .values({
        title: source.title,
        slug,
        description: source.description,
        ingredients: source.ingredients,
        cookingSupplies: source.cookingSupplies,
        steps: source.steps,
        servings: source.servings,
        prepTime: source.prepTime,
        cookTime: source.cookTime,
        difficulty: source.difficulty,
        imageUrl: source.imageUrl, // reference same image files
        imageProvider: source.imageProvider,
        imageAuthorName: source.imageAuthorName,
        imageAuthorUrl: source.imageAuthorUrl,
        imageSourceUrl: source.imageSourceUrl,
        sourceUrl: source.sourceUrl,
        videoUrl: source.videoUrl,
        notes: source.notes,
        isPublished: true,
        copiedFrom: source.id,
        createdBy: user.id,
      })
      .returning()
      .get();

    if (sourceTagIds.length > 0) {
      tx.insert(recipeTags)
        .values(sourceTagIds.map((tagId) => ({ recipeId: created.id, tagId })))
        .run();
    }

    if (collectionIdsToUse.length > 0) {
      const allowedCollections = tx
        .select({ id: collections.id })
        .from(collections)
        .where(and(eq(collections.createdBy, user.id), inArray(collections.id, collectionIdsToUse)))
        .all()
        .map((col) => col.id);

      if (allowedCollections.length > 0) {
        tx.insert(recipeCollections)
          .values(
            allowedCollections.map((collectionId) => ({ recipeId: created.id, collectionId })),
          )
          .run();
      }
    }

    return created;
  });

  scheduleRecipeFlow(copy.id);
  return json({ slug: copy.slug }, { status: 201 });
};
