import { AgentClaimRequestSchema, apiError } from "../../contracts";
import { getConnection } from "../db/client";
import { clientIp, takeBudget } from "../services/abuse";
import { claimAgentWithCookie, SESSION_SECONDS } from "../services/identity";
import { errorResponse, sameOrigin, sessionCookie } from "./helpers";
export async function claimHandler(request: Request): Promise<Response> {
  try {
    const contentType = request.headers.get("content-type") ?? "";
    const body: unknown = contentType.startsWith("application/x-www-form-urlencoded") ? Object.fromEntries(new URLSearchParams(await request.text())) : await request.json();
    const parsed = AgentClaimRequestSchema.safeParse(body);
    if (!parsed.success) return errorResponse(apiError("invalid_action"));
    if (parsed.data.transport === "browser" && !sameOrigin(request)) return errorResponse(apiError("forbidden"));
    return await claimValidated(request, parsed.data);
  } catch { return errorResponse(apiError("temporarily_unavailable")); }
}

/** Caller must validate browser origin or CSRF before invoking this orchestration. */
export async function claimValidated(request: Request, input: import("../../contracts").AgentClaimRequest): Promise<Response> {
  try {
    const delay = await takeBudget(getConnection().db, "claim-ip", clientIp(request) ?? "unknown", 30);
    if (delay) return errorResponse(apiError("rate_limited", delay));
    const result = await claimAgentWithCookie(null, getConnection().db, input);
    if (!result.ok) return errorResponse(result.error);
    const headers = new Headers({ "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" });
    if (result.value.browserSession) headers.set("Set-Cookie", sessionCookie("agent", result.value.browserSession, SESSION_SECONDS));
    return Response.json(result.value.credentials, { headers });
  } catch { return errorResponse(apiError("temporarily_unavailable")); }
}
