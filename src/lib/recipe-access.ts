export type RecipeAccessShape = { createdBy: string; isPublished: boolean };

export function isOwnedBy(entity: { createdBy: string }, userId?: string | null): boolean {
  return Boolean(userId) && entity.createdBy === userId;
}

export function isRecipeOwner(recipe: { createdBy: string }, userId?: string | null): boolean {
  return isOwnedBy(recipe, userId);
}

export function canReadRecipe(recipe: RecipeAccessShape, userId?: string | null): boolean {
  return recipe.isPublished || isRecipeOwner(recipe, userId);
}

export function canModifyRecipe(recipe: { createdBy: string }, userId?: string | null): boolean {
  return isRecipeOwner(recipe, userId);
}
