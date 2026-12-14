export type RecipeAccessShape = { createdBy: string; isPublished: boolean };

export function isRecipeOwner(recipe: { createdBy: string }, userId?: string | null): boolean {
  return Boolean(userId) && recipe.createdBy === userId;
}

export function canReadRecipe(recipe: RecipeAccessShape, userId?: string | null): boolean {
  return recipe.isPublished || isRecipeOwner(recipe, userId);
}

export function canModifyRecipe(recipe: { createdBy: string }, userId?: string | null): boolean {
  return isRecipeOwner(recipe, userId);
}
