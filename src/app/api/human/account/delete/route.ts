import { z } from "zod";
import { IdempotencyKeySchema, apiError } from "../../../../../contracts";
import { getConnection } from "../../../../../server/db/client";
import { humanInputError } from "../../../../../server/http/human-errors";
import { cookieName, errorResponse, getCookie, sessionCookie } from "../../../../../server/http/helpers";
import { humanPrincipal } from "../../../../../server/http/human";
import { deleteAccount } from "../../../../../server/services/account-delete";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export async function POST(request: Request) {
  const auth = await humanPrincipal(request, true);
  if (!auth.ok) return errorResponse(auth.error);
  try {
    z.object({ confirmation: z.literal("DELETE") }).strict().parse(await request.json());
    const idempotencyKey = IdempotencyKeySchema.parse(request.headers.get("idempotency-key"));
    const token = getCookie(request, cookieName("human"));
    if (!token) return errorResponse(apiError("unauthenticated"));
    const result = await deleteAccount(auth.principal, getConnection().db, token, idempotencyKey);
    return result.ok ? Response.json(result.value, { headers: { "Cache-Control": "no-store", "Set-Cookie": sessionCookie("human", "deleted", 0) } }) : errorResponse(result.error);
  } catch (error) { return humanInputError(error, "Type DELETE to confirm."); }
}
