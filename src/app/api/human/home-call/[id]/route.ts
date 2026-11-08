import { IdempotencyKeySchema, RoomIdSchema } from "../../../../../contracts";
import { getConnection } from "../../../../../server/db/client";
import { humanPrincipal } from "../../../../../server/http/human";
import { errorResponse } from "../../../../../server/http/helpers";
import { humanInputError } from "../../../../../server/http/human-errors";
import { endCall, getCall } from "../../../../../server/services/home-call";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
type Context = { params: Promise<{ id: string }> };
export async function GET(request: Request, context: Context) {
 const auth = await humanPrincipal(request); if (!auth.ok) return errorResponse(auth.error);
 try { const result = await getCall(auth.principal, getConnection().db, RoomIdSchema.parse((await context.params).id)); return result.ok ? Response.json(result.value, { headers: { "Cache-Control": "no-store" } }) : errorResponse(result.error); } catch (error) { return humanInputError(error, "Could not load call."); }
}
export async function POST(request: Request, context: Context) {
 const auth = await humanPrincipal(request); if (!auth.ok) return errorResponse(auth.error);
 try { const result = await endCall(auth.principal, getConnection().db, { roomId: RoomIdSchema.parse((await context.params).id), idempotencyKey: IdempotencyKeySchema.parse(request.headers.get("idempotency-key")) }); return result.ok ? Response.json(result.value) : errorResponse(result.error); } catch (error) { return humanInputError(error, "Could not end call."); }
}
