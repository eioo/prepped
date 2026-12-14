import { eq } from "drizzle-orm";
import { canReadRecipe } from "./recipe-access";
import { db } from "./db";
import { recipes, users } from "./schema";
import { applyDirkSecretRecipeMode } from "./recipe-secrets";
import { readRecipeFlow, saveRecipeFlow } from "./recipe-flow-cache";
import { recipeFlowFingerprint } from "./recipe-flow-fingerprint";
import { generateRecipeFlow } from "./recipe-flow-generator";
import { isRecipeFlowPending, runRecipeFlowJob } from "./recipe-flow-jobs";
import { flowCacheOutcome, type RecipeFlow } from "./recipe-flow";

// Route-facing surface: everything a flow consumer needs, so no caller has to
// reach into the cache, queue or fingerprint modules directly.
export { recipeFlowFingerprint as flowFingerprint } from "./recipe-flow-fingerprint";
export { isSameOrigin as isFlowSameOrigin } from "./origin";

export class RecipeFlowError extends Error {
  constructor(
    public code: string,
    public status: number,
  ) {
    super(code);
  }
}

/** Who is asking for a flow. Secret mode travels with the viewer, not the route. */
export interface FlowViewer {
  userId: string | null;
  secretMode: boolean;
}

export function flowViewerFor(userId?: string | null): FlowViewer {
  const secretMode = userId
    ? (db
        .select({ enabled: users.dirkSecretModeEnabled })
        .from(users)
        .where(eq(users.id, userId))
        .get()?.enabled ?? false)
    : false;
  return { userId: userId ?? null, secretMode };
}

function recipeFlowContext(id: number, viewer: FlowViewer) {
  const recipe = db.select().from(recipes).where(eq(recipes.id, id)).get();
  if (!recipe || !canReadRecipe(recipe, viewer.userId)) return null;
  const transformed = applyDirkSecretRecipeMode({
    ingredients: recipe.ingredients,
    steps: recipe.steps,
    enabled: viewer.secretMode,
  });
  const source = { title: recipe.title, ...transformed, servings: recipe.servings };
  return { recipe, source, fingerprint: recipeFlowFingerprint(source) };
}

export type RecipeFlowState =
  | { status: "not-found" }
  | { status: "changed"; fingerprint: string }
  | { status: "ready"; flow: RecipeFlow; fingerprint: string }
  | { status: "pending"; fingerprint: string }
  | { status: "retry"; fingerprint: string }
  | { status: "unavailable"; fingerprint: string };

/**
 * Reads the current flow state for a viewer. `expectedFingerprint` turns a
 * stale client into `changed` instead of reporting the newer flow.
 */
export function readRecipeFlowState(
  id: number,
  viewer: FlowViewer,
  expectedFingerprint?: string,
): RecipeFlowState {
  const current = recipeFlowContext(id, viewer);
  if (!current) return { status: "not-found" };

  const { fingerprint } = current;
  if (expectedFingerprint !== undefined && expectedFingerprint !== fingerprint) {
    return { status: "changed", fingerprint };
  }

  const cached = readRecipeFlow(id, fingerprint, current.source);
  if (cached?.flow) return { status: "ready", flow: cached.flow, fingerprint };
  if (isRecipeFlowPending(`${id}:${fingerprint}`)) return { status: "pending", fingerprint };
  return { status: cached?.retryAfter ? "retry" : "unavailable", fingerprint };
}

export async function prepareRecipeFlow(id: number, viewer: FlowViewer): Promise<RecipeFlow> {
  const current = recipeFlowContext(id, viewer);
  if (!current) throw new RecipeFlowError("RECIPE_CHANGED", 409);

  const cached = readRecipeFlow(id, current.fingerprint, current.source);
  if (cached?.flow) return cached.flow;
  if (flowCacheOutcome(cached) === "cooling-down") {
    throw new RecipeFlowError("FLOW_RETRY_LATER", 429);
  }
  if (
    current.source.steps.length > 70 ||
    current.source.ingredients.length > 150 ||
    JSON.stringify(current.source).length > 40000
  ) {
    throw new RecipeFlowError("FLOW_TOO_LARGE", 422);
  }

  const apiKey = (
    import.meta.env.OPENROUTER_API_KEY ||
    process.env.OPENROUTER_API_KEY ||
    ""
  ).trim();
  if (!apiKey) throw new RecipeFlowError("FLOW_UNAVAILABLE", 503);

  const isCurrent = () => recipeFlowContext(id, viewer)?.fingerprint === current.fingerprint;

  return runRecipeFlowJob(`${id}:${current.fingerprint}`, async () => {
    if (!isCurrent()) throw new RecipeFlowError("RECIPE_CHANGED", 409);
    try {
      const result = await generateRecipeFlow(current.source, {
        apiKey,
        baseUrl:
          import.meta.env.OPENROUTER_BASE_URL ||
          process.env.OPENROUTER_BASE_URL ||
          "https://openrouter.ai/api/v1",
      });
      if (!isCurrent()) throw new RecipeFlowError("RECIPE_CHANGED", 409);
      saveRecipeFlow(id, current.fingerprint, result.flow);
      return result.flow;
    } catch (error) {
      if (isCurrent()) saveRecipeFlow(id, current.fingerprint, null);
      if (error instanceof RecipeFlowError) throw error;
      console.error(
        "[recipes/flow] Generation did not pass",
        error instanceof Error ? error.name : "UnknownError",
      );
      throw new RecipeFlowError("FLOW_UNVERIFIED", 502);
    }
  });
}

export function scheduleRecipeFlow(id: number, viewer: FlowViewer) {
  void prepareRecipeFlow(id, viewer).catch((error) => {
    if (!(error instanceof RecipeFlowError)) {
      console.error(
        "[recipes/flow] Background generation failed",
        error instanceof Error ? error.name : "UnknownError",
      );
    }
  });
}
