import { z } from "zod";
import { IdempotencyKeySchema, RoomIdSchema } from "../../../../../../contracts";
import { getConnection } from "../../../../../../server/db/client";
import { humanPrincipal } from "../../../../../../server/http/human";
import { errorResponse } from "../../../../../../server/http/helpers";
import { humanInputError } from "../../../../../../server/http/human-errors";
import { sendCallLine } from "../../../../../../server/services/home-call";
import { withArmorTiming } from "../../../../../../server/safety/armor-timing";
import { scheduleWakeDelivery } from "../../../../../../server/http/wake-after";
export const runtime = "nodejs";
type Context = { params: Promise<{ id: string }> };
export function POST(request: Request, context: Context) { return withArmorTiming(() => send(request, context)); }
async function send(request: Request, context: Context) {
 const auth = await humanPrincipal(request); if (!auth.ok) return errorResponse(auth.error);
 try { const body = z.object({ text: z.string().min(1).max(280) }).strict().parse(await request.json()); const result = await sendCallLine(auth.principal, getConnection().db, { roomId: RoomIdSchema.parse((await context.params).id), text: body.text, idempotencyKey: IdempotencyKeySchema.parse(request.headers.get("idempotency-key")) }); if (result.ok) scheduleWakeDelivery(); return result.ok ? Response.json(result.value) : errorResponse(result.error); } catch (error) { return humanInputError(error, "Could not send call message."); }
}
