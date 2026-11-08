import { apiError, type Principal } from "../../contracts";
import { getConnection } from "../db/client";
import { authenticateAgent } from "../services/identity";
import { cookieName, getCookie, sameOrigin } from "./helpers";

export async function agentPrincipal(request: Request, purpose: "binding" | "onboarding" | "world"): Promise<{ ok: true; principal: Extract<Principal, { kind: "agent" }> } | { ok: false; error: ReturnType<typeof apiError> }> {
  const auth = request.headers.get("authorization"), cookie = getCookie(request, cookieName("agent"));
  if (auth && !/^Bearer [A-Za-z0-9_-]+$/.test(auth)) return { ok: false, error: apiError("unauthenticated") };
  if (auth && cookie) return { ok: false, error: apiError("unauthenticated") };
  if (!auth && !cookie) return { ok: false, error: apiError("unauthenticated") };
  if (cookie && request.method !== "GET" && request.method !== "HEAD" && !sameOrigin(request)) return { ok: false, error: apiError("forbidden") };
  try {
    const result = await authenticateAgent(null, getConnection().db, { credential: auth ? auth.slice(7) : cookie!, transport: auth ? "bearer" : "browser", purpose });
    return result.ok ? { ok: true, principal: result.value } : result;
  } catch { return { ok: false, error: apiError("temporarily_unavailable") }; }
}
