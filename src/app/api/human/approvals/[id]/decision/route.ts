import { scheduleWakeDelivery } from "../../../../../../server/http/wake-after";
import { humanInputError } from "../../../../../../server/http/human-errors";
import { z } from "zod";
import { ApprovalDecisionSchema, ApprovalIdSchema, IdempotencyKeySchema } from "../../../../../../contracts";
import { getConnection } from "../../../../../../server/db/client";
import { errorResponse } from "../../../../../../server/http/helpers";
import { humanPrincipal } from "../../../../../../server/http/human";
import { decideApproval } from "../../../../../../server/services/home";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  scheduleWakeDelivery();
  const auth = await humanPrincipal(request); if (!auth.ok) return errorResponse(auth.error);
  try {
    const body = z.object({ decision: ApprovalDecisionSchema }).strict().parse(await request.json());
    const result = await decideApproval(auth.principal, getConnection().db, { approvalId: ApprovalIdSchema.parse((await context.params).id), decision: body.decision, idempotencyKey: IdempotencyKeySchema.parse(request.headers.get("idempotency-key")) });
    return result.ok ? Response.json(result.value, { headers: { "Cache-Control": "no-store" } }) : errorResponse(result.error);
  } catch (error) { return humanInputError(error, "Check the approval decision and try again."); }
}
