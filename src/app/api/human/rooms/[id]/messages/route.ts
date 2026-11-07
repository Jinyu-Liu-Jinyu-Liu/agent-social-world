import { withArmorTiming } from "../../../../../../server/safety/armor-timing";
import { humanInputError } from "../../../../../../server/http/human-errors";
import { z } from "zod";
import { EventIdSchema, IdempotencyKeySchema, RoomIdSchema } from "../../../../../../contracts";
import { getConnection } from "../../../../../../server/db/client";
import { errorResponse } from "../../../../../../server/http/helpers";
import { humanPrincipal } from "../../../../../../server/http/human";
import { readHumanMessages, sendHumanMessage } from "../../../../../../server/services/home";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const auth = await humanPrincipal(request); if (!auth.ok) return errorResponse(auth.error);
  try {
    const cursor = new URL(request.url).searchParams.get("beforeEventId");
    const result = await readHumanMessages(auth.principal, getConnection().db, { roomId: RoomIdSchema.parse((await context.params).id), ...(cursor ? { beforeEventId: EventIdSchema.parse(cursor) } : {}) });
    return result.ok ? Response.json(result.value, { headers: { "Cache-Control": "no-store" } }) : errorResponse(result.error);
  } catch (error) { return humanInputError(error, "Check the room or message and try again."); }
}
export function POST(request: Request, context: { params: Promise<{ id: string }> }) { return withArmorTiming(() => send(request, context)); }
async function send(request: Request, context: { params: Promise<{ id: string }> }) {
  const auth = await humanPrincipal(request); if (!auth.ok) return errorResponse(auth.error);
  try {
    const body = z.object({ text: z.string().min(1).max(1000) }).strict().parse(await request.json());
    const result = await sendHumanMessage(auth.principal, getConnection().db, { roomId: RoomIdSchema.parse((await context.params).id), text: body.text, idempotencyKey: IdempotencyKeySchema.parse(request.headers.get("idempotency-key")) });
    return result.ok ? Response.json(result.value, { headers: { "Cache-Control": "no-store" } }) : errorResponse(result.error);
  } catch (error) { return humanInputError(error, "Check the room or message and try again."); }
}
