import type { APIRoute } from "astro";
import { generateObject } from "ai";
import sharp from "sharp";
import { withChatModelFallback } from "../../../lib/ai";
import { toAiClientError } from "../../../lib/ai-errors";
import { requireUser } from "../../../lib/api-auth";
import { apiError, json, parseJsonBody } from "../../../lib/http";
import { decodeBase64Image, ensureValidImageSize, MAX_IMAGE_SIZE_BYTES } from "../../../lib/images";
import {
  resolveTagIds,
  resolveCollectionIds,
  getImportContext,
  buildImportRules,
  normalizeImportedIngredients,
} from "../../../lib/import-shared";
import { normalizeRecipeOutput, recipeOutputSchema } from "../../../lib/recipe-output";

const PHOTO_MAX_FILES = 5;
const PHOTO_MAX_REQUEST_BYTES =
  Math.ceil((PHOTO_MAX_FILES * MAX_IMAGE_SIZE_BYTES * 4) / 3) + 1_000_000;

export const POST: APIRoute = async ({ request, locals }) => {
  const auth = await requireUser(request, locals);
  if (!auth.ok) return auth.response;

  const contentLength = Number(request.headers.get("content-length"));
  if (Number.isFinite(contentLength) && contentLength > PHOTO_MAX_REQUEST_BYTES) {
    return apiError("Photo upload is too large", 413);
  }

  const contentType = request.headers.get("content-type") || "";
  const photoBuffers: Buffer[] = [];

  if (contentType.includes("application/json")) {
    const body = await parseJsonBody<{ photos?: unknown }>(request);
    if (!body.ok) return body.response;

    const photos = Array.isArray(body.data.photos) ? body.data.photos : [];

    if (photos.length > PHOTO_MAX_FILES) {
      return apiError(`You can upload up to ${PHOTO_MAX_FILES} photos`, 400);
    }

    for (const photo of photos) {
      if (typeof photo !== "string") continue;
      const base64Payload = photo.includes(",") ? photo.split(",")[1] : photo;
      if (!base64Payload) continue;
      try {
        photoBuffers.push(decodeBase64Image(base64Payload));
      } catch (error) {
        const message = error instanceof Error ? error.message : "Invalid image";
        return apiError(message, 413);
      }
    }
  } else {
    const formData = await request.formData();
    const photoEntries = formData.getAll("photo");
    const photos = photoEntries.filter((entry): entry is File => entry instanceof File);

    for (const photo of photos) {
      try {
        ensureValidImageSize(photo.size);
      } catch (error) {
        const message = error instanceof Error ? error.message : "Photo upload is too large";
        return apiError(message, 413);
      }
      photoBuffers.push(Buffer.from(await photo.arrayBuffer()));
    }
  }

  if (photoBuffers.length === 0) {
    return apiError("At least one photo is required", 400);
  }

  if (photoBuffers.length > PHOTO_MAX_FILES) {
    return apiError(`You can upload up to ${PHOTO_MAX_FILES} photos`, 400);
  }

  const ctx = getImportContext(auth.user.id);
  const rules = buildImportRules(ctx);

  try {
    const base64Photos = await Promise.all(
      photoBuffers.map(async (buffer) => {
        const processed = await sharp(buffer, { limitInputPixels: 40_000_000 })
          .resize(1600, 1600, { fit: "inside", withoutEnlargement: true })
          .jpeg({ quality: 80 })
          .toBuffer();

        return processed.toString("base64");
      }),
    );

    const imageContent = base64Photos.map((base64) => ({
      type: "image" as const,
      image: `data:image/jpeg;base64,${base64}`,
    }));

    const { object } = await withChatModelFallback((model) =>
      generateObject({
        model,
        schema: recipeOutputSchema,
        messages: [
          {
            role: "user",
            content: [
              ...imageContent,
              {
                type: "text",
                text: `Extract a structured recipe from ${photoBuffers.length > 1 ? "these photos" : "this photo"} of a cookbook page or recipe. If there are multiple photos, combine all pages into one complete recipe.

${rules}${ctx.userInstruction}`,
              },
            ],
          },
        ],
      }),
    );
    const recipe = normalizeRecipeOutput(object);

    const tagIds = recipe.tags?.length ? resolveTagIds(recipe.tags) : [];
    const collectionIds = recipe.collections?.length
      ? resolveCollectionIds(recipe.collections, auth.user.id)
      : [];

    return json({
      ...recipe,
      ingredients: normalizeImportedIngredients(recipe.ingredients),
      tagIds,
      collectionIds,
    });
  } catch (err) {
    const rawMessage = err instanceof Error ? err.message.toLowerCase() : String(err).toLowerCase();
    if (
      rawMessage.includes("unsupported image format") ||
      rawMessage.includes("heif") ||
      rawMessage.includes("heic")
    ) {
      return apiError("Could not process this image format. Please use JPG, PNG, or WebP.", 400);
    }

    const normalized = toAiClientError(err);
    console.error("[recipes/import-photo] AI request failed", {
      code: normalized.code,
      details: normalized.details,
    });

    return apiError(normalized.message, normalized.status, { code: normalized.code });
  }
};
