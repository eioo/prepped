import type { APIRoute } from "astro";
import { and, eq } from "drizzle-orm";
import { requireUser } from "../../../lib/api-auth";
import { db } from "../../../lib/db";
import { json, notFound, parseBody } from "../../../lib/http";
import { canReadRecipe } from "../../../lib/recipe-access";
import { favorites, recipes } from "../../../lib/schema";
import { favoriteToggleSchema } from "../../../lib/validation";

export const POST: APIRoute = async ({ request, locals }) => {
  const auth = await requireUser(request, locals);
  if (!auth.ok) return auth.response;

  const body = await parseBody(request, favoriteToggleSchema);
  if (!body.ok) return body.response;

  const { recipeId } = body.data;
  const recipe = db.select().from(recipes).where(eq(recipes.id, recipeId)).get();
  if (!recipe || !canReadRecipe(recipe, auth.user.id)) {
    return notFound("Recipe not found");
  }

  const existing = db
    .select()
    .from(favorites)
    .where(and(eq(favorites.userId, auth.user.id), eq(favorites.recipeId, recipeId)))
    .get();

  if (existing) {
    db.delete(favorites)
      .where(and(eq(favorites.userId, auth.user.id), eq(favorites.recipeId, recipeId)))
      .run();
    return json({ favorited: false });
  }

  db.insert(favorites).values({ userId: auth.user.id, recipeId }).run();
  return json({ favorited: true });
};
