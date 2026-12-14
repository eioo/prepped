import type { APIRoute } from "astro";
import { requireUser } from "../../../lib/api-auth";
import { apiError, json, parseJsonBody } from "../../../lib/http";
import {
  decodeBase64Image,
  MAX_IMAGE_SIZE_BYTES,
  processAndSaveImage,
  processAndSaveImageBuffer,
} from "../../../lib/images";

const MAX_UPLOAD_REQUEST_BYTES = Math.ceil((MAX_IMAGE_SIZE_BYTES * 4) / 3) + 100_000;

export const POST: APIRoute = async ({ request, locals }) => {
  const auth = await requireUser(request, locals);
  if (!auth.ok) return auth.response;

  const contentLength = Number(request.headers.get("content-length"));
  if (Number.isFinite(contentLength) && contentLength > MAX_UPLOAD_REQUEST_BYTES) {
    return apiError("Request too large", 413);
  }

  const contentType = request.headers.get("content-type") || "";
  let subdir: "recipes" | "cook-logs" = "recipes";

  let file: File | null = null;
  let buffer: Buffer | null = null;
  let mimeType: string | null = null;

  if (contentType.includes("application/json")) {
    const body = await parseJsonBody<{
      image?: unknown;
      subdir?: unknown;
      mimeType?: unknown;
    }>(request);
    if (!body.ok) return body.response;

    if (body.data.subdir === "recipes" || body.data.subdir === "cook-logs") {
      subdir = body.data.subdir;
    }

    const image = typeof body.data.image === "string" ? body.data.image : "";
    if (!image) {
      return apiError("No file provided", 400);
    }

    const dataUrlMatch = image.match(/^data:([^;]+);base64,(.+)$/);
    const base64Payload = dataUrlMatch ? dataUrlMatch[2] : image;
    mimeType =
      dataUrlMatch?.[1] ||
      (typeof body.data.mimeType === "string" ? body.data.mimeType : "") ||
      "image/jpeg";
    try {
      buffer = decodeBase64Image(base64Payload);
    } catch (error) {
      const message = error instanceof Error ? error.message : "Invalid image";
      return apiError(message, 413);
    }
  } else {
    const formData = await request.formData();
    const uploadedFile = formData.get("file");
    const uploadedSubdir = formData.get("subdir");

    if (uploadedSubdir === "recipes" || uploadedSubdir === "cook-logs") {
      subdir = uploadedSubdir;
    }

    if (uploadedFile instanceof File) {
      file = uploadedFile;
    }
  }

  if (subdir !== "recipes" && subdir !== "cook-logs") {
    return apiError("Invalid subdir", 400);
  }

  if (!file && (!buffer || !mimeType)) {
    return apiError("No file provided", 400);
  }

  try {
    const paths = file
      ? await processAndSaveImage(file, subdir)
      : await processAndSaveImageBuffer(buffer!, mimeType!, subdir);

    return json(paths);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Upload failed";
    return apiError(message, 400);
  }
};
