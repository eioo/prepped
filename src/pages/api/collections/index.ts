import type { APIRoute } from "astro";
import { eq } from "drizzle-orm";
import { requireUser } from "../../../lib/api-auth";
import { uniqueCollectionSlug, collectionContentValues } from "../../../lib/collection-store";
import { db } from "../../../lib/db";
import { json, parseBody } from "../../../lib/http";
import { collections } from "../../../lib/schema";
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
  const slug = uniqueCollectionSlug(data.name, auth.user.id);

  const collection = db
    .insert(collections)
    .values({
      ...collectionContentValues(data),
      slug,
      createdBy: auth.user.id,
    })
    .returning()
    .get();

  return json(collection, { status: 201 });
};
