import type { APIRoute } from "astro";
import { and, eq, ne } from "drizzle-orm";
import { requireUser } from "../../../lib/api-auth";
import { db } from "../../../lib/db";
import { apiError, json, notFound, parseBody } from "../../../lib/http";
import { isRecipeOwner } from "../../../lib/recipe-access";
import { collections } from "../../../lib/schema";
import { slugify } from "../../../lib/slugify";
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
  if (!isRecipeOwner(collection, auth.user.id)) {
    return apiError("Forbidden", 403);
  }

  const body = await parseBody(request, collectionSchema);
  if (!body.ok) return body.response;

  const data = body.data;
  let slug = slugify(data.name);
  const existing = db
    .select()
    .from(collections)
    .where(
      and(
        eq(collections.slug, slug),
        eq(collections.createdBy, auth.user.id),
        ne(collections.id, id),
      ),
    )
    .get();
  if (existing) slug = `${slug}-${Date.now()}`;

  const updated = db
    .update(collections)
    .set({
      name: data.name,
      slug,
      description: data.description || null,
      imageUrl: data.imageUrl || null,
      sortOrder: data.sortOrder || 0,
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
  if (!isRecipeOwner(collection, auth.user.id)) {
    return apiError("Forbidden", 403);
  }

  db.delete(collections).where(eq(collections.id, id)).run();
  return new Response(null, { status: 204 });
};
