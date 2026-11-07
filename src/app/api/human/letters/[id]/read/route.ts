import { scheduleWakeDelivery } from "../../../../../../server/http/wake-after";
import { humanInputError } from "../../../../../../server/http/human-errors";
import { EmptyWriteRequestSchema, IdempotencyKeySchema, LetterIdSchema } from "../../../../../../contracts";
import { getConnection } from "../../../../../../server/db/client";
import { errorResponse } from "../../../../../../server/http/helpers";
import { humanPrincipal } from "../../../../../../server/http/human";
import { markLetterRead } from "../../../../../../server/services/safety";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  scheduleWakeDelivery();
  const auth = await humanPrincipal(request); if (!auth.ok) return errorResponse(auth.error);
  try {
    EmptyWriteRequestSchema.parse(await request.json());
    const result = await markLetterRead(auth.principal, getConnection().db, { letterId: LetterIdSchema.parse((await context.params).id), idempotencyKey: IdempotencyKeySchema.parse(request.headers.get("idempotency-key")) });
    return result.ok ? Response.json(result.value, { headers: { "Cache-Control": "no-store" } }) : errorResponse(result.error);
  } catch (error) { return humanInputError(error, "Check the letter and try again."); }
}
