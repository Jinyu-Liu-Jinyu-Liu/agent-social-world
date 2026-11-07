import { ZodError } from "zod";
import { apiError, ReturnPackAckRequestSchema } from "../../../../../contracts";
import { getConnection } from "../../../../../server/db/client";
import { agentPrincipal } from "../../../../../server/http/agent";
import { errorResponse } from "../../../../../server/http/helpers";
import { acknowledgeReturnPack } from "../../../../../server/services/home";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export async function POST(request: Request) {
  const auth = await agentPrincipal(request, "world");
  if (!auth.ok) return errorResponse(auth.error);
  try {
    const input = ReturnPackAckRequestSchema.parse(await request.json());
    const result = await acknowledgeReturnPack(auth.principal, getConnection().db, input);
    return result.ok ? Response.json(result.value, { headers: { "Cache-Control": "no-store" } }) : errorResponse(result.error);
  } catch (error) { return errorResponse(apiError(error instanceof ZodError || error instanceof SyntaxError ? "invalid_action" : "temporarily_unavailable")); }
}
