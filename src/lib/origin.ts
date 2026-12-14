const FORM_CONTENT_TYPES = [
  "application/x-www-form-urlencoded",
  "multipart/form-data",
  "text/plain",
];

function firstHeaderValue(value: string | null): string | undefined {
  return value?.split(",")[0]?.trim().toLowerCase() || undefined;
}

function expectedOrigin(request: Request): string {
  const url = new URL(request.url);

  const protocol = firstHeaderValue(request.headers.get("x-forwarded-proto"));
  if (protocol === "https" || protocol === "http") url.protocol = `${protocol}:`;

  const host = firstHeaderValue(request.headers.get("x-forwarded-host"));
  if (host) url.host = host;

  return url.origin;
}

export function isSameOrigin(request: Request): boolean {
  const site = request.headers.get("sec-fetch-site");
  if (site && site !== "same-origin" && site !== "none") return false;

  const origin = request.headers.get("origin");
  if (!origin) return true;

  return origin === expectedOrigin(request);
}

export function isCrossSiteForm(request: Request): boolean {
  if (["GET", "HEAD", "OPTIONS"].includes(request.method)) return false;

  const origin = request.headers.get("origin");
  if (origin && isSameOrigin(request)) return false;

  const contentType = request.headers.get("content-type")?.toLowerCase();
  return !contentType || FORM_CONTENT_TYPES.some((type) => contentType.includes(type));
}
