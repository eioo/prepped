import type { APIRoute } from "astro";
import { eq } from "drizzle-orm";
import { requireUser } from "../../../lib/api-auth";
import { db } from "../../../lib/db";
import { apiError, json, notFound, parseBody } from "../../../lib/http";
import { isRecipeOwner } from "../../../lib/recipe-access";
import { cookLogs } from "../../../lib/schema";
import { cookLogSchema } from "../../../lib/validation";

export const PUT: APIRoute = async ({ params, request, locals }) => {
  const auth = await requireUser(request, locals);
  if (!auth.ok) return auth.response;

  const id = Number(params.id);
  if (isNaN(id)) {
    return apiError("Invalid ID", 400);
  }

  // Verify ownership
  const log = db.select().from(cookLogs).where(eq(cookLogs.id, id)).get();
  if (!log) {
    return notFound();
  }
  if (!isRecipeOwner(log, auth.user.id)) {
    return apiError("Forbidden", 403);
  }

  const body = await parseBody(request, cookLogSchema);
  if (!body.ok) return body.response;

  const data = body.data;

  const updated = db
    .update(cookLogs)
    .set({
      photoUrl: data.photoUrl || null,
      notes: data.notes || null,
      rating: data.rating || null,
      cookedAt: data.cookedAt ? new Date(data.cookedAt) : undefined,
    })
    .where(eq(cookLogs.id, id))
    .returning()
    .get();

  if (!updated) {
    return notFound();
  }

  return json(updated);
};

export const POST: APIRoute = async ({ params, request, locals }) => {
  const auth = await requireUser(request, locals);
  if (!auth.ok) return auth.response;

  const id = Number(params.id);
  if (isNaN(id)) {
    return apiError("Invalid ID", 400);
  }

  // Verify ownership
  const log = db.select().from(cookLogs).where(eq(cookLogs.id, id)).get();
  if (!log) {
    return new Response(null, { status: 204 });
  }
  if (!isRecipeOwner(log, auth.user.id)) {
    return apiError("Forbidden", 403);
  }

  db.delete(cookLogs).where(eq(cookLogs.id, id)).run();
  return new Response(null, { status: 204 });
};
