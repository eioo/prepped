import { and, eq, ne } from "drizzle-orm";
import { db } from "./db";
import { collections } from "./schema";
import { slugify } from "./slugify";

export function collectionContentValues(data: {
  name: string;
  description?: string;
  imageUrl?: string;
  sortOrder?: number;
}) {
  return {
    name: data.name,
    description: data.description || null,
    imageUrl: data.imageUrl || null,
    sortOrder: data.sortOrder || 0,
  };
}

export function uniqueCollectionSlug(name: string, userId: string, excludeId?: number) {
  const base = slugify(name);
  const existing = db
    .select({ id: collections.id })
    .from(collections)
    .where(
      and(
        eq(collections.slug, base),
        eq(collections.createdBy, userId),
        excludeId === undefined ? undefined : ne(collections.id, excludeId),
      ),
    )
    .get();

  return existing ? `${base}-${Date.now()}` : base;
}
