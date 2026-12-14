import { isSameOrigin } from "./origin";
import { canReadRecipe, type RecipeAccessShape } from "./recipe-access";

export function canReadFlow(recipe: RecipeAccessShape, userId?: string) {
  return canReadRecipe(recipe, userId);
}

export function isFlowSameOrigin(request: Request) {
  return isSameOrigin(request);
}
