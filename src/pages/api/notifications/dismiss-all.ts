import type { APIRoute } from "astro";
import { and, eq, isNull, sql } from "drizzle-orm";
import { requireUser } from "../../../lib/api-auth";
import { db } from "../../../lib/db";
import { json } from "../../../lib/http";
import { notifications } from "../../../lib/schema";

const NO_STORE = { "Cache-Control": "no-store" };

export const POST: APIRoute = async ({ request, locals }) => {
  const auth = await requireUser(request, locals);
  if (!auth.ok) {
    auth.response.headers.set("Cache-Control", "no-store");
    return auth.response;
  }

  const dismissed = db
    .update(notifications)
    .set({ readAt: sql`unixepoch()` })
    .where(and(eq(notifications.recipientId, auth.user.id), isNull(notifications.readAt)))
    .returning({ id: notifications.id })
    .all();

  return json({ ok: true, dismissed: dismissed.length }, { headers: NO_STORE });
};
