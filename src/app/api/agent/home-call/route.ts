import { z } from "zod";
import { apiError, HomeCallActionRequestSchema } from "../../../../contracts";
import { getConnection } from "../../../../server/db/client";
import { agentPrincipal } from "../../../../server/http/agent";
import { errorResponse } from "../../../../server/http/helpers";
import { agentCallAction } from "../../../../server/services/home-call";
export const runtime = "nodejs";
export async function POST(request: Request) {
 const auth = await agentPrincipal(request, "world"); if (!auth.ok) return errorResponse(auth.error);
 try { const form = (request.headers.get("content-type") ?? "").startsWith("application/x-www-form-urlencoded"); const value = form ? Object.fromEntries(new URLSearchParams(await request.text())) : await request.json(); const input = HomeCallActionRequestSchema.parse(value); const result = await agentCallAction(auth.principal, getConnection().db, input); return result.ok ? Response.json(result.value) : errorResponse(result.error); } catch (error) { return errorResponse(apiError(error instanceof z.ZodError || error instanceof SyntaxError ? "invalid_action" : "temporarily_unavailable")); }
}
