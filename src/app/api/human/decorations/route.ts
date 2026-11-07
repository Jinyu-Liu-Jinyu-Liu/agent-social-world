import { z } from "zod";
import { IdempotencyKeySchema, apiError } from "../../../../contracts";
import { getConnection } from "../../../../server/db/client";
import { errorResponse } from "../../../../server/http/helpers";
import { humanPrincipal } from "../../../../server/http/human";
import { getDecorations, moveDecoration } from "../../../../server/services/decorations";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export async function GET(request: Request) {
  const auth = await humanPrincipal(request); if (!auth.ok) return errorResponse(auth.error);
  try { const result = await getDecorations(auth.principal, getConnection().db); return result.ok ? Response.json(result.value) : errorResponse(result.error); }
  catch { return errorResponse(apiError("temporarily_unavailable")); }
}
export async function POST(request: Request) {
  const auth = await humanPrincipal(request); if (!auth.ok) return errorResponse(auth.error);
  try {
    const body = z.object({ id: z.string().min(1).max(200), placement: z.enum(["living_room", "kitchen", "bathroom"]) }).strict().parse(await request.json());
    const result = await moveDecoration(auth.principal, getConnection().db, { ...body, idempotencyKey: IdempotencyKeySchema.parse(request.headers.get("idempotency-key")) });
    return result.ok ? Response.json(result.value) : errorResponse(result.error);
  } catch (error) { return errorResponse(apiError(error instanceof z.ZodError || error instanceof SyntaxError ? "invalid_action" : "temporarily_unavailable")); }
}
