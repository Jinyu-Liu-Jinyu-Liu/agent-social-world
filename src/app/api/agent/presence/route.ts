import { ZodError } from "zod";
import { apiError } from "../../../../contracts";
import { getConnection } from "../../../../server/db/client";
import { agentPrincipal } from "../../../../server/http/agent";
import { errorResponse } from "../../../../server/http/helpers";
import { setPresence } from "../../../../server/services/phone";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export async function POST(request: Request) {
  const auth = await agentPrincipal(request, "world"); if (!auth.ok) return errorResponse(auth.error);
  try {
    const input = await request.json();
    const result = await setPresence(auth.principal, getConnection().db, input);
    return result.ok ? Response.json(result.value, { headers: { "Cache-Control": "no-store" } }) : errorResponse(result.error);
  } catch (error) { return errorResponse(apiError(error instanceof ZodError || error instanceof SyntaxError ? "invalid_action" : "temporarily_unavailable")); }
}
