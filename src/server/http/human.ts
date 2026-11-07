import { eq } from "drizzle-orm";
import { humans } from "../db/schema";
import { apiError, type Principal } from "../../contracts";
import { getConnection } from "../db/client";
import { authenticateAgent, authenticateHuman } from "../services/identity";
import { cookieName, getCookie, sameOrigin } from "./helpers";
export async function humanPrincipal(request: Request, allowUnattested = false): Promise<{ ok: true; principal: Extract<Principal, { kind: "human" }> } | { ok: false; error: ReturnType<typeof apiError> }> {
  const token = getCookie(request, cookieName("human"));
  if (!token) {
    const auth = request.headers.get("authorization");
    const bearer = auth && /^Bearer [A-Za-z0-9_-]+$/.test(auth) ? auth.slice(7) : null;
    const agentCookie = getCookie(request, cookieName("agent"));
    if (!bearer && !agentCookie) return { ok: false, error: apiError("unauthenticated") };
    try {
      const db = getConnection().db;
      for (const candidate of [{ credential: bearer, transport: "bearer" as const }, { credential: agentCookie, transport: "browser" as const }]) {
        if (candidate.credential && (await authenticateAgent(null, db, { credential: candidate.credential, transport: candidate.transport, purpose: "binding" })).ok) return { ok: false, error: apiError("forbidden") };
      }
      return { ok: false, error: apiError("unauthenticated") };
    } catch { return { ok: false, error: apiError("temporarily_unavailable") }; }
  }
  if (request.method !== "GET" && request.method !== "HEAD" && !sameOrigin(request)) return { ok: false, error: apiError("forbidden") };
  try {
    const result = await authenticateHuman(null, getConnection().db, { sessionToken: token });
    if (!result.ok) return result;
    if (!allowUnattested) {
      const [human] = await getConnection().db.select({ adultAttestedAt: humans.adultAttestedAt }).from(humans).where(eq(humans.id, result.value.humanId)).limit(1);
      if (!human?.adultAttestedAt) return { ok: false, error: { ...apiError("forbidden"), message: "Confirm you are 18 or older to continue." } };
    }
    return { ok: true, principal: result.value };
  } catch { return { ok: false, error: apiError("temporarily_unavailable") }; }
}
