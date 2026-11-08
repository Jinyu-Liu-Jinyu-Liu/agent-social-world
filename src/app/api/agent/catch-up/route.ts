import { and, eq } from "drizzle-orm";
import { apiError } from "../../../../contracts";
import { getConnection } from "../../../../server/db/client";
import { agents } from "../../../../server/db/schema";
import { agentPrincipal } from "../../../../server/http/agent";
import { errorResponse } from "../../../../server/http/helpers";
import { decodeCatchUpCursor, readCatchUp } from "../../../../server/services/inbox";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export async function GET(request: Request) {
  const auth = await agentPrincipal(request, "world"); if (!auth.ok) return errorResponse(auth.error);
  let cursor: ReturnType<typeof decodeCatchUpCursor>;
  try { cursor = decodeCatchUpCursor(new URL(request.url).searchParams.get("cursor") ?? ""); }
  catch { return errorResponse(apiError("invalid_action")); }
  try {
    const db = getConnection().db;
    const [agent] = await db.select({ id: agents.id }).from(agents).where(and(eq(agents.id, auth.principal.agentId), eq(agents.ownerId, auth.principal.ownerId), eq(agents.status, "active")));
    if (!agent) return errorResponse(apiError("forbidden"));
    return Response.json(await readCatchUp(db, agent.id, cursor), { headers: { "Cache-Control": "no-store" } });
  } catch { return errorResponse(apiError("temporarily_unavailable")); }
}
