import type { APIRoute } from "astro";
import { and, count, desc, eq, isNull } from "drizzle-orm";
import { requireUser } from "../../../lib/api-auth";
import { db } from "../../../lib/db";
import { json } from "../../../lib/http";
import { notifications, recipeComments, recipes, users } from "../../../lib/schema";

const NO_STORE = { "Cache-Control": "no-store" };

export const GET: APIRoute = async ({ request, locals }) => {
  const auth = await requireUser(request, locals);
  if (!auth.ok) {
    auth.response.headers.set("Cache-Control", "no-store");
    return auth.response;
  }

  const rows = db
    .select({
      id: notifications.id,
      readAt: notifications.readAt,
      createdAt: notifications.createdAt,
      actorName: users.name,
      recipeTitle: recipes.title,
      recipeSlug: recipes.slug,
      recipeOwnerId: recipes.createdBy,
      commentId: recipeComments.id,
      commentBody: recipeComments.body,
      reaction: recipeComments.reaction,
    })
    .from(notifications)
    .innerJoin(users, eq(notifications.actorId, users.id))
    .innerJoin(recipes, eq(notifications.recipeId, recipes.id))
    .innerJoin(recipeComments, eq(notifications.commentId, recipeComments.id))
    .where(and(eq(notifications.recipientId, auth.user.id), isNull(notifications.readAt)))
    .orderBy(desc(notifications.createdAt))
    .limit(20)
    .all();

  const unread =
    db
      .select({ count: count() })
      .from(notifications)
      .where(and(eq(notifications.recipientId, auth.user.id), isNull(notifications.readAt)))
      .get()?.count ?? 0;

  return json(
    {
      unread,
      notifications: rows.map((row) => ({
        ...row,
        href:
          row.recipeOwnerId === auth.user.id
            ? `/recipes/${row.recipeSlug}#comment-${row.commentId}`
            : `/users/${row.recipeOwnerId}/recipes/${row.recipeSlug}#comment-${row.commentId}`,
      })),
    },
    { headers: NO_STORE },
  );
};
