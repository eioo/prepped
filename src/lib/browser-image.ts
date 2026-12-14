import { fetchWithTimeout } from "./http";

export const IMAGE_MAX_EDGE = 1600;
export const IMAGE_JPEG_QUALITY = 0.82;
export const IMAGE_UPLOAD_TIMEOUT_MS = 120_000;

export function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.addEventListener("load", () => {
      if (typeof reader.result === "string") {
        resolve(reader.result);
        return;
      }
      reject(new Error("Failed to read file"));
    });
    reader.addEventListener("error", () =>
      reject(reader.error || new Error("Failed to read file")),
    );
    reader.readAsDataURL(file);
  });
}

export function loadImageFromFile(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.addEventListener("load", () => {
      URL.revokeObjectURL(objectUrl);
      resolve(img);
    });
    img.addEventListener("error", () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error("Could not decode image"));
    });
    img.src = objectUrl;
  });
}

function canvasToJpegBlob(canvas: HTMLCanvasElement, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error("Could not encode image"));
          return;
        }
        resolve(blob);
      },
      "image/jpeg",
      quality,
    );
  });
}

function toJpgFileName(fileName: string) {
  const dot = fileName.lastIndexOf(".");
  if (dot === -1) return `${fileName}.jpg`;
  return `${fileName.slice(0, dot)}.jpg`;
}

export interface NormalizeImageOptions {
  maxEdge?: number;
  quality?: number;
}

export async function normalizeImageForUpload(
  file: File,
  { maxEdge = IMAGE_MAX_EDGE, quality = IMAGE_JPEG_QUALITY }: NormalizeImageOptions = {},
): Promise<File> {
  if (!file.type.startsWith("image/")) return file;

  try {
    const image = await loadImageFromFile(file);
    const longestEdge = Math.max(image.width, image.height);
    const scale = longestEdge > maxEdge ? maxEdge / longestEdge : 1;

    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(image.width * scale));
    canvas.height = Math.max(1, Math.round(image.height * scale));
    const context = canvas.getContext("2d");
    if (!context) return file;

    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    const jpegBlob = await canvasToJpegBlob(canvas, quality);
    return new File([jpegBlob], toJpgFileName(file.name), {
      type: "image/jpeg",
      lastModified: file.lastModified,
    });
  } catch {
    // Fall back to the original file if client conversion fails.
    return file;
  }
}

export function normalizeImagesForUpload(
  files: File[],
  options?: NormalizeImageOptions,
): Promise<File[]> {
  return Promise.all(files.map((file) => normalizeImageForUpload(file, options)));
}

/**
 * Some deployment WAF/proxies reject multipart uploads with 403. Retry the
 * exact same payload as JSON through one shared path.
 */
export async function uploadWithJsonFallback(
  url: string,
  multipartBody: FormData,
  buildJsonBody: () => unknown | Promise<unknown>,
  timeoutMs = IMAGE_UPLOAD_TIMEOUT_MS,
): Promise<Response> {
  const response = await fetchWithTimeout(url, { method: "POST", body: multipartBody }, timeoutMs);
  if (response.status !== 403) return response;

  return fetchWithTimeout(
    url,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(await buildJsonBody()),
    },
    timeoutMs,
  );
}
