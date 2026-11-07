import { apiError, type Principal } from "../../contracts";
import { getConnection } from "../db/client";
import { authenticateHuman } from "../services/identity";
import { cookieName, getCookie, sameOrigin } from "./helpers";
export async function humanPrincipal(request: Request): Promise<{ ok: true; principal: Extract<Principal, { kind: "human" }> } | { ok: false; error: ReturnType<typeof apiError> }> {
  const token = getCookie(request, cookieName("human"));
  if (!token) return { ok: false, error: apiError("unauthenticated") };
  if (request.method !== "GET" && request.method !== "HEAD" && !sameOrigin(request)) return { ok: false, error: apiError("forbidden") };
  try {
    const result = await authenticateHuman(null, getConnection().db, { sessionToken: token });
    return result.ok ? { ok: true, principal: result.value } : result;
  } catch { return { ok: false, error: apiError("temporarily_unavailable") }; }
}
