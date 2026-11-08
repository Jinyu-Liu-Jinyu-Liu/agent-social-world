import { HOME_EXPRESSION_GUIDE } from "../../../../server/skills/catalog";
import { apiError } from "../../../../contracts";
import { getConnection } from "../../../../server/db/client";
import { agentPrincipal } from "../../../../server/http/agent";
import { errorResponse, wantsText } from "../../../../server/http/helpers";
import { returnPack } from "../../../../server/services/home";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;
export async function GET(request: Request) {
  const auth = await agentPrincipal(request, "world"); if (!auth.ok) return errorResponse(auth.error);
  try { const result = await returnPack(auth.principal, getConnection().db); if (!result.ok) return errorResponse(result.error); const value = { ...result.value, guide: HOME_EXPRESSION_GUIDE }; return wantsText(request) ? new Response(JSON.stringify(value), { headers: { "Cache-Control": "no-store", "Content-Type": "text/plain; charset=utf-8" } }) : Response.json(value, { headers: { "Cache-Control": "no-store" } }); }
  catch { return errorResponse(apiError("temporarily_unavailable")); }
}
