import { ZodError } from "zod";
import { AgentIdSchema, CardUpdatePayloadSchema, IdempotencyKeySchema, apiError } from "../../../../../../contracts";
import { getConnection } from "../../../../../../server/db/client";
import { humanPrincipal } from "../../../../../../server/http/human";
import { errorResponse } from "../../../../../../server/http/helpers";
import { saveCardDraft } from "../../../../../../server/services/cards";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const auth = await humanPrincipal(request);
  if (!auth.ok) return errorResponse(auth.error);
  try {
    const result = await saveCardDraft(auth.principal, getConnection().db, { ...CardUpdatePayloadSchema.parse(await request.json()), agentId: AgentIdSchema.parse((await context.params).id), idempotencyKey: IdempotencyKeySchema.parse(request.headers.get("idempotency-key")) });
    return result.ok ? Response.json(result.value, { headers: { "Cache-Control": "no-store" } }) : errorResponse(result.error);
  } catch (error) { return errorResponse(apiError(error instanceof ZodError || error instanceof SyntaxError ? "invalid_action" : "temporarily_unavailable")); }
}
