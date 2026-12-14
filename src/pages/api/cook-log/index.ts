import type { APIRoute } from "astro";
import { requireUser } from "../../../lib/api-auth";
import { db } from "../../../lib/db";
import { json, parseBody } from "../../../lib/http";
import { cookLogs } from "../../../lib/schema";
import { cookLogSchema } from "../../../lib/validation";

export const POST: APIRoute = async ({ request, locals }) => {
  const auth = await requireUser(request, locals);
  if (!auth.ok) return auth.response;

  const body = await parseBody(request, cookLogSchema);
  if (!body.ok) return body.response;

  const data = body.data;

  const log = db
    .insert(cookLogs)
    .values({
      recipeId: data.recipeId,
      photoUrl: data.photoUrl || null,
      notes: data.notes || null,
      rating: data.rating || null,
      cookedAt: data.cookedAt ? new Date(data.cookedAt) : new Date(),
      createdBy: auth.user.id,
    })
    .returning()
    .get();

  return json(log, { status: 201 });
};
