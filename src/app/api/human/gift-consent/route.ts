import { z } from "zod";
import { apiError, IdempotencyKeySchema } from "../../../../contracts";
import { getConnection } from "../../../../server/db/client";
import { humanPrincipal } from "../../../../server/http/human";
import { errorResponse } from "../../../../server/http/helpers";
import { setGiftConsent } from "../../../../server/services/inventory";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const schema = z.object({ senderAgentId: z.string().min(1).max(128), allowed: z.boolean(), idempotencyKey: IdempotencyKeySchema }).strict();
export async function POST(request: Request) {
  const auth = await humanPrincipal(request); if (!auth.ok) return errorResponse(auth.error);
  try { const input = schema.safeParse(await request.json()); if (!input.success) return errorResponse(apiError("invalid_action")); const result = await setGiftConsent(auth.principal, getConnection().db, input.data); return result.ok ? Response.json(result.value) : errorResponse(result.error); }
  catch { return errorResponse(apiError("temporarily_unavailable")); }
}
