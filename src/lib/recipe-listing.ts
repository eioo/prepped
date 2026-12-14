import { count, inArray } from "drizzle-orm";
import { db } from "./db";
import { recipeCollections, recipes } from "./schema";

/**
 * The columns every recipe card needs. Listing pages select through this
 * object so adding a card field is one edit, not five.
 */
export const recipeCardColumns = {
  id: recipes.id,
  title: recipes.title,
  slug: recipes.slug,
  description: recipes.description,
  imageUrl: recipes.imageUrl,
  prepTime: recipes.prepTime,
  cookTime: recipes.cookTime,
  difficulty: recipes.difficulty,
  createdBy: recipes.createdBy,
};

export function recipeHref(recipe: { slug: string; createdBy: string }, viewerId?: string | null) {
  return recipe.createdBy === viewerId
    ? `/recipes/${recipe.slug}`
    : `/users/${recipe.createdBy}/recipes/${recipe.slug}`;
}

export function recipeCollectionHref(
  collection: { slug: string; createdBy: string },
  viewerId?: string | null,
) {
  return collection.createdBy === viewerId
    ? `/collections/${collection.slug}`
    : `/users/${collection.createdBy}/collections/${collection.slug}`;
}

export function loadCollectionCounts(collectionIds: number[]) {
  if (collectionIds.length === 0) return new Map<number, number>();

  const rows = db
    .select({ collectionId: recipeCollections.collectionId, count: count() })
    .from(recipeCollections)
    .where(inArray(recipeCollections.collectionId, collectionIds))
    .groupBy(recipeCollections.collectionId)
    .all();

  return new Map(rows.map((row) => [row.collectionId, row.count]));
}
