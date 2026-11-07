import { AgentIdSchema, IdempotencyKeySchema } from "../../../../../../contracts";
import { getConnection } from "../../../../../../server/db/client";
import { humanPrincipal } from "../../../../../../server/http/human";
import { errorResponse } from "../../../../../../server/http/helpers";
import { humanInputError } from "../../../../../../server/http/human-errors";
import { confirmDisclosure } from "../../../../../../server/services/owner-disclosure";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const auth = await humanPrincipal(request);
  if (!auth.ok) return errorResponse(auth.error);
  try {
    const result = await confirmDisclosure(auth.principal, getConnection().db, AgentIdSchema.parse((await context.params).id), await request.json(), IdempotencyKeySchema.parse(request.headers.get("idempotency-key")));
    return result.ok ? Response.json(result.value, { headers: { "Cache-Control": "no-store" } }) : errorResponse(result.error);
  } catch (error) { return humanInputError(error, "Check your card choices."); }
}
