import type { APIRoute } from "astro";
import { eq } from "drizzle-orm";
import { requireUser } from "../../lib/api-auth";
import { db } from "../../lib/db";
import { apiError, json, parseJsonBody } from "../../lib/http";
import { resolveLocale } from "../../lib/i18n";
import { users } from "../../lib/schema";

type ProfileBody = {
  importPrompt?: unknown;
  chatPrompt?: unknown;
  shoppingPrompt?: unknown;
  cookingSuppliesExpandedByDefault?: unknown;
  dirkSecretModeEnabled?: unknown;
  locale?: unknown;
};

export const POST: APIRoute = async ({ request, locals }) => {
  const auth = await requireUser(request, locals);
  if (!auth.ok) return auth.response;

  const parsed = await parseJsonBody<ProfileBody>(request);
  if (!parsed.ok) return parsed.response;

  const body = parsed.data;
  const importPrompt =
    typeof body.importPrompt === "string" ? body.importPrompt.slice(0, 500) : null;
  const chatPrompt = typeof body.chatPrompt === "string" ? body.chatPrompt.slice(0, 500) : null;
  const shoppingPrompt =
    typeof body.shoppingPrompt === "string" ? body.shoppingPrompt.slice(0, 500) : null;
  const cookingSuppliesExpandedByDefault = body.cookingSuppliesExpandedByDefault === true;
  const dirkSecretModeEnabled = body.dirkSecretModeEnabled === true;

  let locale: string | null | undefined;
  if (typeof body.locale === "string") {
    if (body.locale) {
      const resolved = resolveLocale(body.locale);
      if (!resolved) {
        return apiError("Unsupported language", 400);
      }
      locale = resolved;
    } else {
      locale = null;
    }
  }

  db.update(users)
    .set({
      importPrompt: importPrompt || null,
      chatPrompt: chatPrompt || null,
      shoppingPrompt: shoppingPrompt || null,
      ...(locale !== undefined ? { locale } : {}),
      cookingSuppliesExpandedByDefault,
      dirkSecretModeEnabled,
    })
    .where(eq(users.id, auth.user.id))
    .run();

  return json({ ok: true });
};
