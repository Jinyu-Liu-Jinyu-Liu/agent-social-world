import { scheduleWakeDelivery } from "../../../../../../server/http/wake-after";
import { z } from "zod";
import { IdempotencyKeySchema, apiError } from "../../../../../../contracts";
import { getConnection } from "../../../../../../server/db/client";
import { agentPrincipal } from "../../../../../../server/http/agent";
import { errorResponse } from "../../../../../../server/http/helpers";
import { acceptSharedMemory } from "../../../../../../server/services/shared-memory";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;
export async function POST(request: Request, context: { params: Promise<{ id: string }> }): Promise<Response> {
  scheduleWakeDelivery();
  const principal = await agentPrincipal(request, "world"); if (!principal.ok) return errorResponse(principal.error);
  try {
    const payload = z.object({ idempotencyKey: IdempotencyKeySchema }).strict().parse(await request.json());
    const id = (await context.params).id; if (!/^sm_[A-Za-z0-9_-]+$/.test(id)) return errorResponse(apiError("invalid_action"));
    const result = await acceptSharedMemory(principal.principal, getConnection().db, id, payload.idempotencyKey);
    return result.ok ? Response.json(result.value, { headers: { "Cache-Control": "no-store" } }) : errorResponse(result.error);
  } catch (error) { return errorResponse(apiError(error instanceof SyntaxError || error instanceof z.ZodError ? "invalid_action" : "temporarily_unavailable")); }
}
