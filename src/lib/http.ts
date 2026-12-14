export type HttpResult<T> = { ok: true; data: T } | { ok: false; response: Response };

/**
 * Run a fetch-like operation with one abort deadline. Shared by browser and
 * server callers so timeout semantics cannot drift.
 */
export async function withTimeout<T>(
  run: (signal: AbortSignal) => Promise<T>,
  timeoutMs: number,
): Promise<T> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await run(controller.signal);
  } finally {
    clearTimeout(timeout);
  }
}

export function fetchWithTimeout(
  input: RequestInfo | URL,
  init: RequestInit,
  timeoutMs: number,
): Promise<Response> {
  return withTimeout((signal) => fetch(input, { ...init, signal }), timeoutMs);
}

type BodySchema<T> = {
  safeParse: (
    value: unknown,
  ) =>
    | { success: true; data: T }
    | { success: false; error: { flatten: () => unknown; issues: unknown[] } };
};

export function json(data: unknown, init?: ResponseInit): Response {
  const headers = new Headers(init?.headers);
  if (!headers.has("Content-Type")) headers.set("Content-Type", "application/json");
  return new Response(JSON.stringify(data), { ...init, headers });
}

export function apiError(message: string, status = 400, extra?: Record<string, unknown>): Response {
  return json({ error: message, ...extra }, { status });
}

export function unauthorized(): Response {
  return apiError("Unauthorized", 401);
}

export function notFound(message = "Not found"): Response {
  return apiError(message, 404);
}

export async function parseJsonBody<T = unknown>(request: Request): Promise<HttpResult<T>> {
  try {
    return { ok: true, data: (await request.json()) as T };
  } catch {
    return { ok: false, response: apiError("Invalid JSON", 400) };
  }
}

export async function parseBody<T>(
  request: Request,
  schema: BodySchema<T>,
): Promise<HttpResult<T>> {
  const parsed = await parseJsonBody(request);
  if (!parsed.ok) return parsed;

  const result = schema.safeParse(parsed.data);
  if (!result.success) {
    return {
      ok: false,
      response: json(
        { error: result.error.flatten(), issues: result.error.issues },
        { status: 400 },
      ),
    };
  }

  return { ok: true, data: result.data };
}
