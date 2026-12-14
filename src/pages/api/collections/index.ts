import type { APIRoute } from "astro";
import { and, eq } from "drizzle-orm";
import { requireUser } from "../../../lib/api-auth";
import { db } from "../../../lib/db";
import { json, parseBody } from "../../../lib/http";
import { collections } from "../../../lib/schema";
import { slugify } from "../../../lib/slugify";
import { collectionSchema } from "../../../lib/validation";

export const GET: APIRoute = async ({ request, locals }) => {
  const auth = await requireUser(request, locals);
  if (!auth.ok) return auth.response;

  const all = db
    .select({ id: collections.id, name: collections.name })
    .from(collections)
    .where(eq(collections.createdBy, auth.user.id))
    .all();

  return json(all);
};

export const POST: APIRoute = async ({ request, locals }) => {
  const auth = await requireUser(request, locals);
  if (!auth.ok) return auth.response;

  const body = await parseBody(request, collectionSchema);
  if (!body.ok) return body.response;

  const data = body.data;
  let slug = slugify(data.name);
  const existing = db
    .select()
    .from(collections)
    .where(and(eq(collections.slug, slug), eq(collections.createdBy, auth.user.id)))
    .get();
  if (existing) slug = `${slug}-${Date.now()}`;

  const collection = db
    .insert(collections)
    .values({
      name: data.name,
      slug,
      description: data.description || null,
      imageUrl: data.imageUrl || null,
      sortOrder: data.sortOrder || 0,
      createdBy: auth.user.id,
    })
    .returning()
    .get();

  return json(collection, { status: 201 });
};
