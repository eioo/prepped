import type { APIRoute } from "astro";
import { requireUser } from "../../../lib/api-auth";
import { json, parseJsonBody } from "../../../lib/http";
import {
  clearShoppingListStateForUser,
  getShoppingListStateForUser,
  saveShoppingListStateForUser,
} from "../../../lib/shopping-list-db";

export const GET: APIRoute = async ({ request, locals }) => {
  const auth = await requireUser(request, locals);
  if (!auth.ok) return auth.response;

  const state = getShoppingListStateForUser(auth.user.id);

  return json(state);
};

export const POST: APIRoute = async ({ request, locals }) => {
  const auth = await requireUser(request, locals);
  if (!auth.ok) return auth.response;

  const body = await parseJsonBody(request);
  if (!body.ok) return body.response;

  const state = saveShoppingListStateForUser(auth.user.id, body.data);

  return json(state);
};

export const DELETE: APIRoute = async ({ request, locals }) => {
  const auth = await requireUser(request, locals);
  if (!auth.ok) return auth.response;

  const state = clearShoppingListStateForUser(auth.user.id);

  return json(state);
};
