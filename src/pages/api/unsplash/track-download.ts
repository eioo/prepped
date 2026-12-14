import type { APIRoute } from "astro";
import { requireUser } from "../../../lib/api-auth";
import { apiError, json, parseJsonBody } from "../../../lib/http";
import { UnsafeUrlError, assertPublicHttpUrl } from "../../../lib/url-safety";
import { fetchUnsplash, getUnsplashAccessKey, isUnsplashApiUrl } from "../../../lib/unsplash";

export const POST: APIRoute = async ({ request, locals }) => {
  const auth = await requireUser(request, locals);
  if (!auth.ok) return auth.response;

  const accessKey = getUnsplashAccessKey();
  if (!accessKey) {
    return apiError("Unsplash is not configured yet.", 503);
  }

  const body = await parseJsonBody<{ downloadLocation?: unknown }>(request);
  if (!body.ok) return body.response;

  const downloadLocation =
    typeof body.data.downloadLocation === "string" ? body.data.downloadLocation : "";
  if (!downloadLocation) {
    return apiError("Download location is required.", 400);
  }

  try {
    const safeUrl = (await assertPublicHttpUrl(downloadLocation)).toString();
    if (!isUnsplashApiUrl(safeUrl)) {
      return apiError("Invalid Unsplash download location.", 400);
    }

    const response = await fetchUnsplash(safeUrl, {
      headers: {
        Authorization: `Client-ID ${accessKey}`,
      },
    });

    if (!response.ok) {
      const data = (await response.json().catch(() => null)) as { errors?: string[] } | null;
      const upstreamMessage = data?.errors?.find(
        (value) => typeof value === "string" && value.trim(),
      );
      const message =
        response.status === 401
          ? "Unsplash rejected the access key. Check UNSPLASH_ACCESS_KEY and restart the server."
          : upstreamMessage || "Unsplash download tracking failed.";

      return apiError(message, 502);
    }

    return json({ ok: true });
  } catch (error) {
    if (error instanceof UnsafeUrlError) {
      return apiError(error.message, 400);
    }

    const message =
      error instanceof DOMException && error.name === "AbortError"
        ? "Unsplash download tracking timed out."
        : "Unsplash download tracking failed.";

    return apiError(message, 502);
  }
};
