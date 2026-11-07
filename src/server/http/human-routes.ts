import { z } from "zod";
import { CreateAgentInviteSchema, IdempotencyKeySchema, apiError } from "../../contracts";
import { getConnection } from "../db/client";
import { approveBinding, createAgentInvite, getHuman, pauseAgent, resumeAgent, revokeAgent } from "../services/identity";
import { humanPrincipal } from "./human";
import { errorResponse, safeNext } from "./helpers";
async function readInput(request: Request): Promise<{ body: Record<string, unknown>; form: boolean; next: string }> {
  const form = (request.headers.get("content-type") ?? "").startsWith("application/x-www-form-urlencoded");
  if (!form) return { body: await request.json() as Record<string, unknown>, form, next: "/home" };
  const fields = new URLSearchParams(await request.text()), next = safeNext(fields.get("next")); fields.delete("next");
  return { body: Object.fromEntries(fields), form, next };
}
function success(value: unknown, request: Request, form = false, next = "/home") {
  return form ? new Response(null, { status: 303, headers: { Location: new URL(next, request.url).toString(), "Cache-Control": "no-store" } }) : Response.json(value, { headers: { "Cache-Control": "no-store" } });
}
export async function meHandler(request: Request): Promise<Response> {
  const auth = await humanPrincipal(request); if (!auth.ok) return errorResponse(auth.error);
  try { const result = await getHuman(auth.principal, getConnection().db); return result.ok ? success(result.value, request) : errorResponse(result.error); } catch { return errorResponse(apiError("temporarily_unavailable")); }
}
export async function inviteHandler(request: Request): Promise<Response> {
  const auth = await humanPrincipal(request); if (!auth.ok) return errorResponse(auth.error);
  try {
    const body = await readInput(request), parsed = CreateAgentInviteSchema.parse(body.body);
    const result = await createAgentInvite(auth.principal, getConnection().db, parsed);
    // Capability URLs must be returned to their owner, not placed in redirects.
    return result.ok ? success(result.value, request) : errorResponse(result.error);
  } catch (error) { return errorResponse(apiError(error instanceof z.ZodError || error instanceof SyntaxError ? "invalid_action" : "temporarily_unavailable")); }
}
export async function ownerAction(request: Request, id: string, action: "approve" | "pause" | "resume" | "revoke"): Promise<Response> {
  const auth = await humanPrincipal(request); if (!auth.ok) return errorResponse(auth.error);
  try {
    const body = await readInput(request), parsed = z.object({ idempotencyKey: IdempotencyKeySchema }).strict().parse(body.body), db = getConnection().db;
    const result = action === "approve" ? await approveBinding(auth.principal, db, { bindingId: id, ...parsed }) : action === "pause" ? await pauseAgent(auth.principal, db, { agentId: id, ...parsed }) : action === "resume" ? await resumeAgent(auth.principal, db, { agentId: id, ...parsed }) : await revokeAgent(auth.principal, db, { agentId: id, ...parsed });
    return result.ok ? success(result.value, request, body.form, body.next) : errorResponse(result.error);
  } catch (error) { return errorResponse(apiError(error instanceof z.ZodError || error instanceof SyntaxError ? "invalid_action" : "temporarily_unavailable")); }
}
