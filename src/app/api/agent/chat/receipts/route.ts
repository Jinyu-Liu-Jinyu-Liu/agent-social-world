import { and, eq } from "drizzle-orm";
import { apiError } from "../../../../../contracts";
import { getConnection } from "../../../../../server/db/client";
import { agentPhones, agents } from "../../../../../server/db/schema";
import { agentPrincipal } from "../../../../../server/http/agent";
import { errorResponse } from "../../../../../server/http/helpers";
import { setReadReceipts } from "../../../../../server/services/chat";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "no-store" };
export async function GET(request: Request) {
  const auth = await agentPrincipal(request, "world"); if (!auth.ok) return errorResponse(auth.error);
  const db = getConnection().db;
  const [row] = await db.select({ allowed: agentPhones.readReceiptsAllowed }).from(agents).leftJoin(agentPhones, eq(agentPhones.agentId, agents.id)).where(and(eq(agents.id, auth.principal.agentId), eq(agents.ownerId, auth.principal.ownerId), eq(agents.status, "active")));
  return row ? Response.json({ allowed: row.allowed ?? false }, { headers }) : errorResponse(apiError("forbidden"));
}
export async function POST(request: Request) {
  const auth = await agentPrincipal(request, "world"); if (!auth.ok) return errorResponse(auth.error);
  try { const result = await setReadReceipts(auth.principal, getConnection().db, await request.json()); return result.ok ? Response.json(result.value, { headers }) : errorResponse(result.error); }
  catch (error) { return errorResponse(apiError(error instanceof SyntaxError ? "invalid_action" : "temporarily_unavailable")); }
}
