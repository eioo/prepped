import type { APIRoute } from "astro";
import { requireUser } from "../../../lib/api-auth";
import { apiError, json } from "../../../lib/http";
import {
  fetchUnsplash,
  getUnsplashAccessKey,
  toUnsplashPhotoResult,
  UNSPLASH_API_BASE_URL,
} from "../../../lib/unsplash";

interface UnsplashSearchResponse {
  results?: Array<{
    id: string;
    alt_description?: string | null;
    description?: string | null;
    urls: { small: string; regular: string };
    links: { html: string; download_location: string };
    user: { name: string; links: { html: string } };
  }>;
  errors?: string[];
}

export const GET: APIRoute = async ({ request, locals }) => {
  const auth = await requireUser(request, locals);
  if (!auth.ok) return auth.response;

  const accessKey = getUnsplashAccessKey();
  if (!accessKey) {
    return apiError("Unsplash is not configured yet.", 503);
  }

  const url = new URL(request.url);
  const query = url.searchParams.get("q")?.trim() || "";
  if (!query) {
    return apiError("Search query is required.", 400);
  }

  const upstreamUrl = new URL(`${UNSPLASH_API_BASE_URL}/search/photos`);
  upstreamUrl.searchParams.set("query", query);
  upstreamUrl.searchParams.set("page", "1");
  upstreamUrl.searchParams.set("per_page", "15");
  upstreamUrl.searchParams.set("orientation", "landscape");
  upstreamUrl.searchParams.set("content_filter", "high");

  try {
    const response = await fetchUnsplash(upstreamUrl.toString(), {
      headers: {
        Authorization: `Client-ID ${accessKey}`,
      },
    });

    const data = (await response.json().catch(() => null)) as UnsplashSearchResponse | null;

    if (!response.ok) {
      const upstreamMessage = data?.errors?.find(
        (value) => typeof value === "string" && value.trim(),
      );
      const message =
        response.status === 401
          ? "Unsplash rejected the access key. Check UNSPLASH_ACCESS_KEY and restart the server."
          : upstreamMessage || "Unsplash search failed.";

      return apiError(message, 502);
    }

    const results =
      data && Array.isArray(data.results) ? data.results.map(toUnsplashPhotoResult) : [];

    return json({ results });
  } catch (error) {
    const message =
      error instanceof DOMException && error.name === "AbortError"
        ? "Unsplash search timed out."
        : "Unsplash search failed.";

    return apiError(message, 502);
  }
};
