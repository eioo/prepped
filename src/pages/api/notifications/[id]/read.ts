import type { APIRoute } from "astro";
import { and, eq } from "drizzle-orm";
import { requireUser } from "../../../../lib/api-auth";
import { db } from "../../../../lib/db";
import { json } from "../../../../lib/http";
import { notifications } from "../../../../lib/schema";

const NO_STORE = { "Cache-Control": "no-store" };

export const POST: APIRoute = async ({ params, request, locals }) => {
  const auth = await requireUser(request, locals);
  if (!auth.ok) {
    auth.response.headers.set("Cache-Control", "no-store");
    return auth.response;
  }

  const id = Number(params.id);
  if (!Number.isInteger(id) || id <= 0) {
    return json({ error: "Invalid notification id" }, { status: 400, headers: NO_STORE });
  }

  db.update(notifications)
    .set({ readAt: new Date() })
    .where(and(eq(notifications.id, id), eq(notifications.recipientId, auth.user.id)))
    .run();

  return json({ ok: true }, { headers: NO_STORE });
};
