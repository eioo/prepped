import type { APIRoute } from "astro";
import { eq } from "drizzle-orm";
import { createApiToken, requireUser } from "../../../lib/api-auth";
import { db } from "../../../lib/db";
import { json } from "../../../lib/http";
import { users } from "../../../lib/schema";

export const POST: APIRoute = async ({ request, locals }) => {
  const auth = await requireUser(request, locals);
  if (!auth.ok) return auth.response;

  const createdAt = new Date();
  const apiToken = createApiToken();

  db.update(users)
    .set({
      apiTokenHash: apiToken.hash,
      apiTokenPreview: apiToken.preview,
      apiTokenCreatedAt: createdAt,
      apiTokenLastUsedAt: null,
      updatedAt: createdAt,
    })
    .where(eq(users.id, auth.user.id))
    .run();

  return json({
    token: apiToken.token,
    preview: apiToken.preview,
    createdAt: createdAt.toISOString(),
    lastUsedAt: null,
  });
};

export const DELETE: APIRoute = async ({ request, locals }) => {
  const auth = await requireUser(request, locals);
  if (!auth.ok) return auth.response;

  db.update(users)
    .set({
      apiTokenHash: null,
      apiTokenPreview: null,
      apiTokenCreatedAt: null,
      apiTokenLastUsedAt: null,
      updatedAt: new Date(),
    })
    .where(eq(users.id, auth.user.id))
    .run();

  return json({ ok: true });
};
