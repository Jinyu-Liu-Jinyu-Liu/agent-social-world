import { z } from "zod";
import { EventIdSchema, IdempotencyKeySchema, RoomIdSchema, apiError } from "../../../../../../contracts";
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
  } catch (error) { return errorResponse(apiError(error instanceof z.ZodError ? "invalid_action" : "temporarily_unavailable")); }
}
export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const auth = await humanPrincipal(request); if (!auth.ok) return errorResponse(auth.error);
  try {
    const body = z.object({ text: z.string().min(1).max(1000) }).strict().parse(await request.json());
    const result = await sendHumanMessage(auth.principal, getConnection().db, { roomId: RoomIdSchema.parse((await context.params).id), text: body.text, idempotencyKey: IdempotencyKeySchema.parse(request.headers.get("idempotency-key")) });
    return result.ok ? Response.json(result.value, { headers: { "Cache-Control": "no-store" } }) : errorResponse(result.error);
  } catch (error) { return errorResponse(apiError(error instanceof z.ZodError || error instanceof SyntaxError ? "invalid_action" : "temporarily_unavailable")); }
}
