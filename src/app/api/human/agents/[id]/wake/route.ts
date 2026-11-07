import { z } from "zod";
import { IdempotencyKeySchema, AgentIdSchema } from "../../../../../../contracts";
import { getConnection } from "../../../../../../server/db/client";
import { humanPrincipal } from "../../../../../../server/http/human";
import { errorResponse } from "../../../../../../server/http/helpers";
import { humanInputError } from "../../../../../../server/http/human-errors";
import { setWakeAllowed } from "../../../../../../server/services/wake";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const auth = await humanPrincipal(request); if (!auth.ok) return errorResponse(auth.error);
  try {
    const { allowed } = z.object({ allowed: z.boolean() }).strict().parse(await request.json());
    const result = await setWakeAllowed(auth.principal, getConnection().db, AgentIdSchema.parse((await context.params).id), allowed, IdempotencyKeySchema.parse(request.headers.get("idempotency-key")));
    return result.ok ? Response.json(result.value, { headers: { "Cache-Control": "no-store" } }) : Response.json({ error: result.error }, { status: result.error.code === "forbidden" ? 403 : 409, headers: { "Cache-Control": "no-store" } });
  } catch (error) { return humanInputError(error, "Could not change wake-up permission."); }
}
