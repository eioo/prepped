import type { APIRoute } from "astro";
import { requireUser } from "../../../../lib/api-auth";
import { json, parseJsonBody } from "../../../../lib/http";
import {
  flowViewerFor,
  isFlowSameOrigin,
  prepareRecipeFlow,
  readRecipeFlowState,
  RecipeFlowError,
} from "../../../../lib/recipe-flow-service";

const PRIVATE_NO_STORE = { "Cache-Control": "private, no-store" };

function reply(value: unknown, status = 200) {
  return json(value, { status, headers: PRIVATE_NO_STORE });
}

function parsedId(params: Record<string, string | undefined>) {
  const id = Number(params.id);
  return Number.isSafeInteger(id) && id >= 1 ? id : null;
}

export const GET: APIRoute = async ({ params, url, locals }) => {
  const id = parsedId(params);
  if (!id) return reply({ error: "Not found" }, 404);

  const state = readRecipeFlowState(
    id,
    flowViewerFor(locals.user?.id),
    url.searchParams.get("fingerprint") ?? "",
  );

  switch (state.status) {
    case "not-found":
      return reply({ error: "Not found" }, 404);
    case "changed":
      return reply({ error: "Recipe changed", code: "RECIPE_CHANGED" }, 409);
    case "ready":
      return reply({ status: "ready", flow: state.flow, fingerprint: state.fingerprint });
    case "pending":
      return reply({ status: "pending" });
    case "retry":
      return reply({ error: "Generation failed", code: "FLOW_UNVERIFIED" }, 502);
    case "unavailable":
      return reply({ error: "Recipe flow is unavailable", code: "FLOW_UNAVAILABLE" }, 503);
  }
};

export const POST: APIRoute = async ({ params, request, locals }) => {
  const auth = await requireUser(request, locals);
  if (!auth.ok) return reply({ error: "Sign in to generate this view" }, 401);
  if (!isFlowSameOrigin(request)) return reply({ error: "Invalid origin" }, 403);

  const id = parsedId(params);
  if (!id) return reply({ error: "Not found" }, 404);

  const viewer = flowViewerFor(auth.user.id);
  const current = readRecipeFlowState(id, viewer);
  if (current.status === "not-found") return reply({ error: "Not found" }, 404);

  const body = await parseJsonBody<{ fingerprint?: unknown }>(request);
  if (!body.ok) return reply({ error: "Invalid JSON" }, 400);
  if (body.data.fingerprint !== current.fingerprint) {
    return reply({ error: "Recipe changed", code: "RECIPE_CHANGED" }, 409);
  }

  try {
    const flow = await prepareRecipeFlow(id, viewer);
    const latest = readRecipeFlowState(id, viewer);
    if (latest.status === "not-found" || latest.fingerprint !== current.fingerprint) {
      return reply({ error: "Recipe changed", code: "RECIPE_CHANGED" }, 409);
    }
    return reply({ status: "ready", flow, fingerprint: current.fingerprint });
  } catch (error) {
    if (error instanceof RecipeFlowError) {
      return reply({ error: error.message, code: error.code }, error.status);
    }
    console.error(
      "[recipes/flow] Generation failed",
      error instanceof Error ? error.name : "UnknownError",
    );
    return reply({ error: "Recipe flow is unavailable", code: "FLOW_UNAVAILABLE" }, 503);
  }
};
