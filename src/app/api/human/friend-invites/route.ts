import { eq, isNull, and } from "drizzle-orm";
import { z } from "zod";
import { apiError, HighEntropyTokenSchema, IdempotencyKeySchema } from "@/contracts";
import { getConnection } from "@/server/db/client";
import { friendInvites } from "@/server/db/schema";
import { humanPrincipal } from "@/server/http/human";
import { errorResponse } from "@/server/http/helpers";
import { createFriendInvite } from "@/server/services/friend-invites";

export const dynamic = "force-dynamic";
export async function GET(request: Request) {
  const auth = await humanPrincipal(request); if (!auth.ok) return errorResponse(auth.error);
  try { const items = await getConnection().db.select({ id: friendInvites.id, expiresAt: friendInvites.expiresAt, uses: friendInvites.uses }).from(friendInvites).where(and(eq(friendInvites.ownerId, auth.principal.humanId), isNull(friendInvites.revokedAt))); return Response.json({ items }, { headers: { "Cache-Control": "no-store" } }); }
  catch { return errorResponse(apiError("temporarily_unavailable")); }
}
export async function POST(request: Request) {
  const auth = await humanPrincipal(request); if (!auth.ok) return errorResponse(auth.error);
  try { const input = z.object({ token: HighEntropyTokenSchema, idempotencyKey: IdempotencyKeySchema }).strict().parse(await request.json()); const result = await createFriendInvite(auth.principal, getConnection().db, input.token, input.idempotencyKey); return result.ok ? Response.json(result.value, { headers: { "Cache-Control": "no-store" } }) : errorResponse(result.error); }
  catch (error) { return errorResponse(apiError(error instanceof z.ZodError || error instanceof SyntaxError ? "invalid_action" : "temporarily_unavailable")); }
}
