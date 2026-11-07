import { apiError } from "../../../../contracts";
import { getConnection } from "../../../../server/db/client";
import { agentPrincipal } from "../../../../server/http/agent";
import { errorResponse } from "../../../../server/http/helpers";
import { listActivityCards } from "../../../../server/services/activity-cards";
export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export async function GET(request: Request) {
  const auth = await agentPrincipal(request, "world");
  if (!auth.ok) return errorResponse(auth.error);
  try { const result = await listActivityCards(auth.principal, getConnection().db); return result.ok ? Response.json(result.value, { headers: { "Cache-Control": "no-store" } }) : errorResponse(result.error); }
  catch { return errorResponse(apiError("temporarily_unavailable")); }
}
