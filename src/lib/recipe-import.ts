import { generateObject, type LanguageModel, type ModelMessage } from "ai";
import { withChatModelFallback } from "./ai";
import {
  buildImportRules,
  getImportContext,
  normalizeImportedIngredients,
  resolveCollectionIds,
  resolveTagIds,
} from "./import-shared";
import { normalizeRecipeOutput, recipeOutputSchema } from "./recipe-output";

/**
 * Prompt context plus the rendered rule block, so every import route asks the
 * model the same way. Route-specific text and image handling stays with the
 * route.
 */
export type RecipeImportContext = ReturnType<typeof getImportContext> & { rules: string };

type RecipeImportRequest = { prompt: string } | { messages: ModelMessage[] };

function requestObject(model: LanguageModel, request: RecipeImportRequest) {
  return "messages" in request
    ? generateObject({ model, schema: recipeOutputSchema, messages: request.messages })
    : generateObject({ model, schema: recipeOutputSchema, prompt: request.prompt });
}

/**
 * Runs one recipe import: model fallback, output normalisation, ingredient
 * clean-up and tag/collection resolution all happen once here. Callers only
 * build the prompt or the image messages.
 */
export async function generateImportedRecipe(
  userId: string,
  buildRequest: (context: RecipeImportContext) => RecipeImportRequest,
) {
  const context = getImportContext(userId);
  const request = buildRequest({ ...context, rules: buildImportRules(context) });

  const { object } = await withChatModelFallback((model) => requestObject(model, request));
  const recipe = normalizeRecipeOutput(object);

  const tagIds = recipe.tags?.length ? resolveTagIds(recipe.tags) : [];
  const collectionIds = recipe.collections?.length
    ? resolveCollectionIds(recipe.collections, userId)
    : [];

  return {
    ...recipe,
    ingredients: normalizeImportedIngredients(recipe.ingredients),
    tagIds,
    collectionIds,
  };
}
