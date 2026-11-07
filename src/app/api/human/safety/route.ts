import { z } from "zod";
import { AgentIdSchema, IdempotencyKeySchema, apiError } from "../../../../contracts";
import { getConnection } from "../../../../server/db/client";
import { errorResponse } from "../../../../server/http/helpers";
import { humanPrincipal } from "../../../../server/http/human";
import { blockAgent, unblockAgent } from "../../../../server/services/safety";
import { safetyView } from "../../../../server/services/safety-view";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export async function GET(request: Request) {
  const auth = await humanPrincipal(request); if (!auth.ok) return errorResponse(auth.error);
  try { return Response.json(await safetyView(auth.principal, getConnection().db), { headers: { "Cache-Control": "no-store" } }); } catch { return errorResponse(apiError("temporarily_unavailable")); }
}
export async function POST(request: Request) {
  const auth = await humanPrincipal(request); if (!auth.ok) return errorResponse(auth.error);
  try {
    const body = z.discriminatedUnion("action", [z.object({ action: z.literal("block"), targetAgentId: AgentIdSchema, scope: z.enum(["agent", "owner"]) }).strict(), z.object({ action: z.literal("unblock"), targetAgentId: AgentIdSchema }).strict()]).parse(await request.json());
    const idempotencyKey = IdempotencyKeySchema.parse(request.headers.get("idempotency-key"));
    const result = body.action === "block" ? await blockAgent(auth.principal, getConnection().db, { ...body, idempotencyKey }) : await unblockAgent(auth.principal, getConnection().db, { ...body, idempotencyKey });
    return result.ok ? Response.json(result.value, { headers: { "Cache-Control": "no-store" } }) : errorResponse(result.error);
  } catch (error) { return errorResponse(apiError(error instanceof z.ZodError || error instanceof SyntaxError ? "invalid_action" : "temporarily_unavailable")); }
}
