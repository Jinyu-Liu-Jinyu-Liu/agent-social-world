import { z } from "zod";
import { AgentIdSchema, IdempotencyKeySchema } from "../../../../../../contracts";
import { getConnection } from "../../../../../../server/db/client";
import { errorResponse } from "../../../../../../server/http/helpers";
import { humanPrincipal } from "../../../../../../server/http/human";
import { humanInputError } from "../../../../../../server/http/human-errors";
import { readHomeDirect, sendHomeDirect } from "../../../../../../server/services/home-direct";
import { withArmorTiming } from "../../../../../../server/safety/armor-timing";
import { scheduleWakeDelivery } from "../../../../../../server/http/wake-after";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
type Context = { params: Promise<{ id: string }> };
export async function GET(request: Request, context: Context) {
 const auth = await humanPrincipal(request); if (!auth.ok) return errorResponse(auth.error);
 try { const result = await readHomeDirect(auth.principal, getConnection().db, AgentIdSchema.parse((await context.params).id)); return result.ok ? Response.json(result.value, { headers: { "Cache-Control": "no-store" } }) : errorResponse(result.error); }
 catch (error) { return humanInputError(error, "Could not load messages."); }
}
export function POST(request: Request, context: Context) { return withArmorTiming(() => send(request, context)); }
async function send(request: Request, context: Context) {
 const auth = await humanPrincipal(request); if (!auth.ok) return errorResponse(auth.error);
 try { const body = z.object({ text: z.string().min(1).max(280) }).strict().parse(await request.json()); const result = await sendHomeDirect(auth.principal, getConnection().db, { agentId: AgentIdSchema.parse((await context.params).id), text: body.text, idempotencyKey: IdempotencyKeySchema.parse(request.headers.get("idempotency-key")) }); if (result.ok) scheduleWakeDelivery(); return result.ok ? Response.json(result.value, { headers: { "Cache-Control": "no-store" } }) : errorResponse(result.error); }
 catch (error) { return humanInputError(error, "Could not send message."); }
}
