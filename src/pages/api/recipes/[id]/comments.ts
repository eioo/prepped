import type { APIRoute } from "astro";
import { and, desc, eq } from "drizzle-orm";
import { requireUser } from "../../../../lib/api-auth";
import { db } from "../../../../lib/db";
import { apiError, json, notFound, parseBody } from "../../../../lib/http";
import { canReadRecipe, isRecipeOwner } from "../../../../lib/recipe-access";
import { notifications, recipeComments, recipes, users } from "../../../../lib/schema";
import { recipeCommentSchema } from "../../../../lib/validation";

export const GET: APIRoute = async ({ params }) => {
  const recipeId = Number(params.id);
  if (!Number.isInteger(recipeId) || recipeId <= 0) {
    return apiError("Invalid recipe id", 400);
  }

  const recipe = db.select().from(recipes).where(eq(recipes.id, recipeId)).get();
  if (!recipe || !canReadRecipe(recipe)) {
    return notFound("Recipe not found");
  }

  const comments = db
    .select({
      id: recipeComments.id,
      body: recipeComments.body,
      reaction: recipeComments.reaction,
      createdAt: recipeComments.createdAt,
      authorId: recipeComments.authorId,
      authorName: users.name,
    })
    .from(recipeComments)
    .innerJoin(users, eq(recipeComments.authorId, users.id))
    .where(eq(recipeComments.recipeId, recipeId))
    .orderBy(desc(recipeComments.createdAt))
    .all();

  return json({ comments });
};

export const POST: APIRoute = async ({ params, request, locals }) => {
  const auth = await requireUser(request, locals);
  if (!auth.ok) return auth.response;

  const recipeId = Number(params.id);
  if (!Number.isInteger(recipeId) || recipeId <= 0) {
    return apiError("Invalid recipe id", 400);
  }

  const recipe = db.select().from(recipes).where(eq(recipes.id, recipeId)).get();
  if (!recipe || !canReadRecipe(recipe, auth.user.id)) {
    return notFound("Recipe not found");
  }

  const body = await parseBody(request, recipeCommentSchema);
  if (!body.ok) return body.response;

  const data = body.data;
  const comment = db
    .insert(recipeComments)
    .values({
      recipeId,
      authorId: auth.user.id,
      body: data.body || null,
      reaction: data.reaction || null,
    })
    .returning()
    .get();

  if (!isRecipeOwner(recipe, auth.user.id)) {
    db.insert(notifications)
      .values({
        recipientId: recipe.createdBy,
        actorId: auth.user.id,
        recipeId,
        commentId: comment.id,
        type: "recipe_comment",
      })
      .run();
  }

  const created = db
    .select({
      id: recipeComments.id,
      body: recipeComments.body,
      reaction: recipeComments.reaction,
      createdAt: recipeComments.createdAt,
      authorId: recipeComments.authorId,
      authorName: users.name,
    })
    .from(recipeComments)
    .innerJoin(users, eq(recipeComments.authorId, users.id))
    .where(and(eq(recipeComments.id, comment.id), eq(recipeComments.recipeId, recipeId)))
    .get();

  return json(created, { status: 201 });
};
