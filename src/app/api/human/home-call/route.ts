import { z } from "zod";
import { AgentIdSchema, IdempotencyKeySchema, RoomIdSchema } from "../../../../contracts";
import { getConnection } from "../../../../server/db/client";
import { humanPrincipal } from "../../../../server/http/human";
import { errorResponse } from "../../../../server/http/helpers";
import { humanInputError } from "../../../../server/http/human-errors";
import { startCall } from "../../../../server/services/home-call";
export const runtime = "nodejs";
export async function POST(request: Request) {
 const auth = await humanPrincipal(request); if (!auth.ok) return errorResponse(auth.error);
 try { const body = z.object({ agentId: AgentIdSchema, groupRoomId: RoomIdSchema.optional() }).strict().parse(await request.json()); const result = await startCall(auth.principal, getConnection().db, { ...body, idempotencyKey: IdempotencyKeySchema.parse(request.headers.get("idempotency-key")) }); return result.ok ? Response.json(result.value) : errorResponse(result.error); } catch (error) { return humanInputError(error, "Could not start call."); }
}
