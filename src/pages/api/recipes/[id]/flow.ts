import type { APIRoute } from "astro";
import { eq } from "drizzle-orm";
import { requireUser } from "../../../../lib/api-auth";
import { db } from "../../../../lib/db";
import { json, parseJsonBody } from "../../../../lib/http";
import { isSameOrigin } from "../../../../lib/origin";
import { canReadFlow } from "../../../../lib/recipe-flow-access";
import { readRecipeFlow } from "../../../../lib/recipe-flow-cache";
import { isRecipeFlowPending } from "../../../../lib/recipe-flow-jobs";
import {
  prepareRecipeFlow,
  recipeFlowContext,
  RecipeFlowError,
} from "../../../../lib/recipe-flow-service";
import { users } from "../../../../lib/schema";

const PRIVATE_NO_STORE = { "Cache-Control": "private, no-store" };

function reply(value: unknown, status = 200) {
  return json(value, { status, headers: PRIVATE_NO_STORE });
}

function context(id: number, userId?: string) {
  const secretMode = userId
    ? (db
        .select({ enabled: users.dirkSecretModeEnabled })
        .from(users)
        .where(eq(users.id, userId))
        .get()?.enabled ?? false)
    : false;
  const current = recipeFlowContext(id, secretMode);
  return current && canReadFlow(current.recipe, userId) ? { ...current, secretMode } : null;
}

export const GET: APIRoute = async ({ params, url, locals }) => {
  const id = Number(params.id);
  if (!Number.isSafeInteger(id) || id < 1) return reply({ error: "Not found" }, 404);
  const current = context(id, locals.user?.id);
  if (!current) return reply({ error: "Not found" }, 404);
  if (url.searchParams.get("fingerprint") !== current.fingerprint)
    return reply({ error: "Recipe changed", code: "RECIPE_CHANGED" }, 409);
  const cached = readRecipeFlow(id, current.fingerprint, current.source);
  if (cached?.flow)
    return reply({ status: "ready", flow: cached.flow, fingerprint: current.fingerprint });
  if (isRecipeFlowPending(`${id}:${current.fingerprint}`)) return reply({ status: "pending" });
  if (cached?.retryAfter)
    return reply({ error: "Generation failed", code: "FLOW_UNVERIFIED" }, 502);
  return reply({ error: "Recipe flow is unavailable", code: "FLOW_UNAVAILABLE" }, 503);
};

export const POST: APIRoute = async ({ params, request, locals }) => {
  const auth = await requireUser(request, locals);
  if (!auth.ok) return reply({ error: "Sign in to generate this view" }, 401);
  if (!isSameOrigin(request)) return reply({ error: "Invalid origin" }, 403);
  const id = Number(params.id);
  if (!Number.isSafeInteger(id) || id < 1) return reply({ error: "Not found" }, 404);
  const current = context(id, auth.user.id);
  if (!current) return reply({ error: "Not found" }, 404);

  const body = await parseJsonBody<{ fingerprint?: unknown }>(request);
  if (!body.ok) return reply({ error: "Invalid JSON" }, 400);

  if (body.data.fingerprint !== current.fingerprint)
    return reply({ error: "Recipe changed", code: "RECIPE_CHANGED" }, 409);
  try {
    const flow = await prepareRecipeFlow(id, current.secretMode);
    const latest = context(id, auth.user.id);
    if (!latest || latest.fingerprint !== current.fingerprint)
      return reply({ error: "Recipe changed", code: "RECIPE_CHANGED" }, 409);
    return reply({ status: "ready", flow, fingerprint: current.fingerprint });
  } catch (error) {
    if (error instanceof RecipeFlowError)
      return reply({ error: error.message, code: error.code }, error.status);
    console.error(
      "[recipes/flow] Generation failed",
      error instanceof Error ? error.name : "UnknownError",
    );
    return reply({ error: "Recipe flow is unavailable", code: "FLOW_UNAVAILABLE" }, 503);
  }
};
