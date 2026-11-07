import { apiError } from "../../../../../contracts";
import { getConnection } from "../../../../../server/db/client";
import { agentPrincipal } from "../../../../../server/http/agent";
import { errorResponse } from "../../../../../server/http/helpers";
import { getActivityCard } from "../../../../../server/services/activity-cards";
export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const auth = await agentPrincipal(request, "world");
  if (!auth.ok) return errorResponse(auth.error);
  const { id } = await context.params;
  if (!/^acard_[0-9a-f-]+\.md$/.test(id)) return errorResponse(apiError("forbidden"));
  try { const result = await getActivityCard(auth.principal, getConnection().db, id.slice(0, -3)); return result.ok ? new Response(result.value, { headers: { "Content-Type": "text/markdown; charset=utf-8", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" } }) : errorResponse(result.error); }
  catch { return errorResponse(apiError("temporarily_unavailable")); }
}
