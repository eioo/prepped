import type { APIRoute } from "astro";
import { eq } from "drizzle-orm";
import { requireUser } from "../../../lib/api-auth";
import { uniqueCollectionSlug, collectionContentValues } from "../../../lib/collection-store";
import { db } from "../../../lib/db";
import { apiError, json, notFound, parseBody } from "../../../lib/http";
import { isOwnedBy } from "../../../lib/recipe-access";
import { collections } from "../../../lib/schema";
import { collectionSchema } from "../../../lib/validation";

export const PUT: APIRoute = async ({ params, request, locals }) => {
  const auth = await requireUser(request, locals);
  if (!auth.ok) return auth.response;

  const id = Number(params.id);
  if (isNaN(id)) {
    return apiError("Invalid ID", 400);
  }

  // Verify ownership
  const collection = db.select().from(collections).where(eq(collections.id, id)).get();
  if (!collection) {
    return notFound();
  }
  if (!isOwnedBy(collection, auth.user.id)) {
    return apiError("Forbidden", 403);
  }

  const body = await parseBody(request, collectionSchema);
  if (!body.ok) return body.response;

  const data = body.data;
  const slug = uniqueCollectionSlug(data.name, auth.user.id, id);

  const updated = db
    .update(collections)
    .set({
      ...collectionContentValues(data),
      slug,
      updatedAt: new Date(),
    })
    .where(eq(collections.id, id))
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
  const collection = db.select().from(collections).where(eq(collections.id, id)).get();
  if (!collection) {
    return new Response(null, { status: 204 });
  }
  if (!isOwnedBy(collection, auth.user.id)) {
    return apiError("Forbidden", 403);
  }

  db.delete(collections).where(eq(collections.id, id)).run();
  return new Response(null, { status: 204 });
};
