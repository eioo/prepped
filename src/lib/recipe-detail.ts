import { and, count, desc, eq, inArray } from "drizzle-orm";
import { db } from "./db";
import {
  collections,
  cookLogs,
  favorites,
  recipeCollections,
  recipeComments,
  recipeTags,
  recipes,
  tags,
  users,
} from "./schema";
import { buildRecipePlainText, groupRecipeIngredients } from "./recipe-export";
import { applyDirkSecretRecipeMode } from "./recipe-secrets";
import { t } from "./i18n";

export interface RecipeDetailOptions {
  slug: string;
  ownerId: string;
  viewerId?: string | null;
}

function getYouTubeId(url: string) {
  const match = url.match(
    /(?:youtu\.be\/|youtube\.com\/(?:embed\/|v\/|watch\?v=|shorts\/))([a-zA-Z0-9_-]{11})/,
  );
  return match ? match[1] : null;
}

function getInstagramEmbedPath(url: string) {
  const match = url.match(/instagram\.com\/((?:p|reel)\/[A-Za-z0-9_-]+)/);
  return match ? match[1] : null;
}

function getTikTokVideoId(url: string) {
  const match = url.match(/tiktok\.com\/(?:embed\/v2\/|embed\/|@[^/]+\/video\/)(\d+)/);
  return match ? match[1] : null;
}

function loadViewerCollections(viewerId: string) {
  const rows = db
    .select({ id: collections.id, name: collections.name })
    .from(collections)
    .where(eq(collections.createdBy, viewerId))
    .all();

  if (rows.length === 0) return [];

  const counts = db
    .select({ collectionId: recipeCollections.collectionId, count: count() })
    .from(recipeCollections)
    .where(
      inArray(
        recipeCollections.collectionId,
        rows.map((row) => row.id),
      ),
    )
    .groupBy(recipeCollections.collectionId)
    .all();
  const countByCollection = new Map(counts.map((row) => [row.collectionId, row.count]));

  return rows
    .map((row) => ({ ...row, recipeCount: countByCollection.get(row.id) ?? 0 }))
    .toSorted((a, b) => b.recipeCount - a.recipeCount);
}

/**
 * Everything a recipe detail view needs: the row, its related rows, viewer
 * preferences, and the derived video/plain-text values. Both detail routes
 * cross this interface so the body has one shape to render.
 */
export function loadRecipeDetail({ slug, ownerId, viewerId = null }: RecipeDetailOptions) {
  const recipe = db
    .select()
    .from(recipes)
    .where(and(eq(recipes.slug, slug), eq(recipes.createdBy, ownerId)))
    .get();
  if (!recipe) return null;

  const recipeTagList = db
    .select({ name: tags.name, slug: tags.slug })
    .from(recipeTags)
    .innerJoin(tags, eq(recipeTags.tagId, tags.id))
    .where(eq(recipeTags.recipeId, recipe.id))
    .all();

  const recipeCollectionList = db
    .select({ name: collections.name, slug: collections.slug })
    .from(recipeCollections)
    .innerJoin(collections, eq(recipeCollections.collectionId, collections.id))
    .where(
      and(eq(recipeCollections.recipeId, recipe.id), eq(collections.createdBy, recipe.createdBy)),
    )
    .all();

  const logs = db
    .select({
      id: cookLogs.id,
      photoUrl: cookLogs.photoUrl,
      notes: cookLogs.notes,
      rating: cookLogs.rating,
      cookedAt: cookLogs.cookedAt,
      authorName: users.name,
    })
    .from(cookLogs)
    .leftJoin(users, eq(cookLogs.createdBy, users.id))
    .where(eq(cookLogs.recipeId, recipe.id))
    .orderBy(cookLogs.cookedAt)
    .all();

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
    .where(eq(recipeComments.recipeId, recipe.id))
    .orderBy(desc(recipeComments.createdAt))
    .all()
    .map((comment) => ({ ...comment, createdAt: comment.createdAt.toISOString() }));

  const author = recipe.createdBy
    ? db
        .select({ id: users.id, name: users.name })
        .from(users)
        .where(eq(users.id, recipe.createdBy))
        .get()
    : null;

  const viewerPreferences = viewerId
    ? db
        .select({
          cookingSuppliesExpandedByDefault: users.cookingSuppliesExpandedByDefault,
          dirkSecretModeEnabled: users.dirkSecretModeEnabled,
        })
        .from(users)
        .where(eq(users.id, viewerId))
        .get()
    : null;

  const copiedFromSource = recipe.copiedFrom
    ? db
        .select({
          id: recipes.id,
          slug: recipes.slug,
          createdBy: recipes.createdBy,
          authorName: users.name,
        })
        .from(recipes)
        .innerJoin(users, eq(recipes.createdBy, users.id))
        .where(eq(recipes.id, recipe.copiedFrom))
        .get()
    : null;

  const isFavorited =
    viewerId !== null &&
    !!db
      .select()
      .from(favorites)
      .where(and(eq(favorites.userId, viewerId), eq(favorites.recipeId, recipe.id)))
      .get();

  const viewerCollections = viewerId ? loadViewerCollections(viewerId) : [];

  const forkedRecipe = viewerId
    ? db
        .select({ id: recipes.id, slug: recipes.slug })
        .from(recipes)
        .where(and(eq(recipes.copiedFrom, recipe.id), eq(recipes.createdBy, viewerId)))
        .get()
    : null;

  const savedCollectionIds = viewerId
    ? db
        .select({ id: collections.id })
        .from(recipeCollections)
        .innerJoin(collections, eq(recipeCollections.collectionId, collections.id))
        .where(and(eq(recipeCollections.recipeId, recipe.id), eq(collections.createdBy, viewerId)))
        .all()
        .map((row) => row.id)
    : [];

  const dirkSecretModeEnabled = viewerPreferences?.dirkSecretModeEnabled ?? false;
  const { ingredients, steps } = applyDirkSecretRecipeMode({
    ingredients: recipe.ingredients,
    steps: recipe.steps,
    enabled: dirkSecretModeEnabled,
  });

  const recipePlainText = buildRecipePlainText({
    title: recipe.title,
    ingredients,
    steps,
    notes: recipe.notes,
    labels: {
      ingredients: t("recipe.ingredients"),
      steps: t("recipe.steps"),
      notes: t("recipe.notes"),
      minutes: t("recipe.minutes"),
      hours: t("recipe.hours"),
      toTaste: t("recipe.toTaste"),
    },
  });

  const videoUrl = recipe.videoUrl || recipe.sourceUrl || "";
  const youtubeId = recipe.videoUrl ? getYouTubeId(recipe.videoUrl) : null;
  const instagramEmbedPath = getInstagramEmbedPath(videoUrl);
  const tiktokVideoId = !youtubeId && !instagramEmbedPath ? getTikTokVideoId(videoUrl) : null;

  return {
    recipe,
    tags: recipeTagList,
    collections: recipeCollectionList,
    logs,
    comments,
    author,
    copiedFromSource,
    isFavorited,
    isOwner: viewerId === recipe.createdBy,
    viewerCollections,
    alreadyForked: Boolean(forkedRecipe),
    forkSlug: forkedRecipe?.slug,
    savedCollectionIds,
    ingredients,
    steps,
    ingredientGroups: groupRecipeIngredients(ingredients),
    cookingSupplies: recipe.cookingSupplies ?? [],
    cookingSuppliesExpandedByDefault: viewerPreferences?.cookingSuppliesExpandedByDefault ?? false,
    dirkSecretModeEnabled,
    recipePlainText,
    youtubeId,
    instagramEmbedPath,
    tiktokVideoId,
    totalTime: (recipe.prepTime ?? 0) + (recipe.cookTime ?? 0),
    hasUnsplashAttribution:
      recipe.imageProvider === "unsplash" &&
      Boolean(recipe.imageAuthorName && recipe.imageAuthorUrl && recipe.imageSourceUrl),
  };
}

export type RecipeDetail = NonNullable<ReturnType<typeof loadRecipeDetail>>;
