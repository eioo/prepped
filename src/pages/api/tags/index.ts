import type { APIRoute } from "astro";
import { eq } from "drizzle-orm";
import { requireUser } from "../../../lib/api-auth";
import { db } from "../../../lib/db";
import { apiError, json, parseJsonBody } from "../../../lib/http";
import { tags } from "../../../lib/schema";
import { slugify } from "../../../lib/slugify";

export const POST: APIRoute = async ({ request, locals }) => {
  const auth = await requireUser(request, locals);
  if (!auth.ok) return auth.response;

  const body = await parseJsonBody<{ name?: unknown }>(request);
  if (!body.ok) return body.response;

  const { name } = body.data;
  if (!name || typeof name !== "string") {
    return apiError("Name required", 400);
  }

  const slug = slugify(name);
  const existing = db.select().from(tags).where(eq(tags.slug, slug)).get();
  if (existing) {
    return json(existing);
  }

  const tag = db.insert(tags).values({ name: name.trim(), slug }).returning().get();

  return json(tag, { status: 201 });
};

export const GET: APIRoute = async () => {
  const allTags = db.select().from(tags).all();
  return json(allTags);
};
