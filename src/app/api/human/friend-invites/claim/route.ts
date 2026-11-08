import { z } from "zod";
import { apiError, HighEntropyTokenSchema, IdempotencyKeySchema } from "@/contracts";
import { getConnection } from "@/server/db/client";
import { humanPrincipal } from "@/server/http/human";
import { errorResponse } from "@/server/http/helpers";
import { claimFriendInvite } from "@/server/services/friend-invites";
export async function POST(request: Request) {
  const auth = await humanPrincipal(request); if (!auth.ok) return errorResponse(auth.error);
  try { const input = z.object({ token: HighEntropyTokenSchema, idempotencyKey: IdempotencyKeySchema }).strict().parse(await request.json()); const result = await claimFriendInvite(auth.principal, getConnection().db, input.token, input.idempotencyKey); return result.ok ? Response.json(result.value, { headers: { "Cache-Control": "no-store" } }) : errorResponse(result.error); }
  catch (error) { return errorResponse(apiError(error instanceof z.ZodError || error instanceof SyntaxError ? "invalid_action" : "temporarily_unavailable")); }
}
