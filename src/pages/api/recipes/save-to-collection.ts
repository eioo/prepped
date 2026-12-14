import type { APIRoute } from "astro";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { requireUser } from "../../../lib/api-auth";
import { db } from "../../../lib/db";
import { json, notFound, parseBody } from "../../../lib/http";
import { canReadRecipe } from "../../../lib/recipe-access";
import { recipeCollections, collections, recipes } from "../../../lib/schema";

const saveSchema = z.object({
  recipeId: z.number().int().positive(),
  collectionIds: z.array(z.number().int().positive()),
});

export const POST: APIRoute = async ({ request, locals }) => {
  const auth = await requireUser(request, locals);
  if (!auth.ok) return auth.response;

  const body = await parseBody(request, saveSchema);
  if (!body.ok) return body.response;

  const { recipeId, collectionIds } = body.data;

  // Verify recipe exists
  const recipe = db.select().from(recipes).where(eq(recipes.id, recipeId)).get();
  if (!recipe || !canReadRecipe(recipe, auth.user.id)) {
    return notFound("Recipe not found");
  }

  // Get all user's collections
  const userCollections = db
    .select({ id: collections.id })
    .from(collections)
    .where(eq(collections.createdBy, auth.user.id))
    .all();
  const userCollectionIds = new Set(userCollections.map((c) => c.id));

  // Get current saved state for this recipe across user's collections
  const currentSaved = db
    .select({ collectionId: recipeCollections.collectionId })
    .from(recipeCollections)
    .innerJoin(collections, eq(recipeCollections.collectionId, collections.id))
    .where(and(eq(recipeCollections.recipeId, recipeId), eq(collections.createdBy, auth.user.id)))
    .all()
    .map((r) => r.collectionId);
  const currentSet = new Set(currentSaved);
  const desiredSet = new Set([...new Set(collectionIds)].filter((id) => userCollectionIds.has(id)));

  const { added, removed } = db.transaction((tx) => {
    let addedCount = 0;
    for (const colId of desiredSet) {
      if (!currentSet.has(colId)) {
        tx.insert(recipeCollections).values({ recipeId, collectionId: colId }).run();
        addedCount++;
      }
    }

    let removedCount = 0;
    for (const colId of currentSet) {
      if (!desiredSet.has(colId)) {
        tx.delete(recipeCollections)
          .where(
            and(
              eq(recipeCollections.recipeId, recipeId),
              eq(recipeCollections.collectionId, colId),
            ),
          )
          .run();
        removedCount++;
      }
    }

    return { added: addedCount, removed: removedCount };
  });

  return json({ added, removed }, { status: 200 });
};
