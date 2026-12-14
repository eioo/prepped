import { and, eq, ne } from "drizzle-orm";
import { db } from "./db";
import { recipes } from "./schema";
import { slugify } from "./slugify";
import type { RecipeInput } from "./validation";

/**
 * Slug uniqueness is scoped to the owner. Excluding the current row lets the
 * edit path keep its slug when the title is unchanged.
 */
export function uniqueRecipeSlug(title: string, userId: string, excludeId?: number) {
  const base = slugify(title);
  const existing = db
    .select({ id: recipes.id })
    .from(recipes)
    .where(
      and(
        eq(recipes.slug, base),
        eq(recipes.createdBy, userId),
        excludeId === undefined ? undefined : ne(recipes.id, excludeId),
      ),
    )
    .get();

  return existing ? `${base}-${Date.now()}` : base;
}

/**
 * The recipe columns every write path shares. `slug` and `createdBy` stay with
 * the caller because create and update derive them differently.
 */
export function recipeContentValues(data: RecipeInput) {
  return {
    title: data.title,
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
  };
}
