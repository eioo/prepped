import type { APIRoute } from "astro";
import { apiError, parseJsonBody } from "@/lib/http";

export const POST: APIRoute = async ({ request }) => {
  const inviteCode = import.meta.env.INVITE_CODE;
  if (!inviteCode) {
    return new Response(null, { status: 200 });
  }

  const body = await parseJsonBody<{ code?: unknown }>(request);
  if (!body.ok) return body.response;

  if (body.data.code === inviteCode) {
    return new Response(null, { status: 200 });
  }

  return apiError("Invalid invite code", 403);
};
