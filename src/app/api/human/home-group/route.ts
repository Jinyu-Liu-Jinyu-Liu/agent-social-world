import { z } from "zod";
import { AgentIdSchema, IdempotencyKeySchema, InvitationIdSchema, RoomIdSchema } from "../../../../contracts";
import { getConnection } from "../../../../server/db/client";
import { errorResponse } from "../../../../server/http/helpers";
import { humanPrincipal } from "../../../../server/http/human";
import { humanInputError } from "../../../../server/http/human-errors";
import { listHomeGroups, mutateHomeGroup } from "../../../../server/services/home-group";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const Mutation = z.discriminatedUnion("action", [z.object({ action: z.literal("create"), hostAgentId: AgentIdSchema }).strict(), z.object({ action: z.literal("invite"), hostAgentId: AgentIdSchema, guestAgentId: AgentIdSchema }).strict(), z.object({ action: z.enum(["accept", "decline"]), invitationId: InvitationIdSchema }).strict(), z.object({ action: z.literal("remove"), roomId: RoomIdSchema, agentId: AgentIdSchema }).strict()]);
export async function GET(request: Request) {
 const auth = await humanPrincipal(request); if (!auth.ok) return errorResponse(auth.error);
 const result = await listHomeGroups(auth.principal, getConnection().db); return result.ok ? Response.json(result.value, { headers: { "Cache-Control": "no-store" } }) : errorResponse(result.error);
}
export async function POST(request: Request) {
 const auth = await humanPrincipal(request); if (!auth.ok) return errorResponse(auth.error);
 try { const input = Mutation.parse(await request.json()); const result = await mutateHomeGroup(auth.principal, getConnection().db, input, IdempotencyKeySchema.parse(request.headers.get("idempotency-key"))); return result.ok ? Response.json(result.value) : errorResponse(result.error); }
 catch (error) { return humanInputError(error, "Could not update group."); }
}
