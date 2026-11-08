import { z } from "zod";
import { AppearanceChangeSchema, AgentIdSchema, IdempotencyKeySchema, apiError } from "../../../../contracts";
import { getConnection } from "../../../../server/db/client";
import { errorResponse } from "../../../../server/http/helpers";
import { humanPrincipal } from "../../../../server/http/human";
import { ownerAppearance, saveOwnerAppearance } from "../../../../server/services/appearance";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export async function GET(request: Request) {
 const auth = await humanPrincipal(request); if (!auth.ok) return errorResponse(auth.error);
 const id = AgentIdSchema.safeParse(new URL(request.url).searchParams.get("agentId")); if (!id.success) return errorResponse(apiError("invalid_action"));
 try { const result = await ownerAppearance(auth.principal, getConnection().db, id.data); return result.ok ? Response.json(result.value, { headers: { "Cache-Control": "no-store" } }) : errorResponse(result.error); } catch { return errorResponse(apiError("temporarily_unavailable")); }
}
export async function PATCH(request: Request) {
 const auth = await humanPrincipal(request); if (!auth.ok) return errorResponse(auth.error);
 try {
  const input = z.object({ agentId: AgentIdSchema, change: AppearanceChangeSchema.optional(), dismissPrompt: z.boolean().optional() }).strict().parse(await request.json());
  const key = IdempotencyKeySchema.parse(request.headers.get("idempotency-key"));
  const result = await saveOwnerAppearance(auth.principal, getConnection().db, { ...input, idempotencyKey: key });
  return result.ok ? Response.json(result.value, { headers: { "Cache-Control": "no-store" } }) : errorResponse(result.error);
 } catch (error) { return errorResponse(error instanceof z.ZodError ? apiError("invalid_action") : apiError("temporarily_unavailable")); }
}
