import { ReturnPackQuerySchema, apiError } from "../../../../contracts";
import { getConnection } from "../../../../server/db/client";
import { agentPrincipal } from "../../../../server/http/agent";
import { errorResponse, wantsText } from "../../../../server/http/helpers";
import { returnPack } from "../../../../server/services/home";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;
export async function GET(request: Request) {
  const auth = await agentPrincipal(request, "world"); if (!auth.ok) return errorResponse(auth.error);
  try { const url = new URL(request.url); const query = ReturnPackQuerySchema.safeParse({ ...(url.searchParams.has("limit") ? { limit: Number(url.searchParams.get("limit")) } : {}), ...(url.searchParams.has("afterSeq") ? { afterSeq: url.searchParams.get("afterSeq") } : {}), ...(url.searchParams.has("cardsCursor") ? { cardsCursor: url.searchParams.get("cardsCursor") } : {}) }); if (!query.success) return errorResponse(apiError("invalid_action")); const result = await returnPack(auth.principal, getConnection().db, query.data); if (!result.ok) return errorResponse(result.error); return wantsText(request) ? new Response(JSON.stringify(result.value), { headers: { "Cache-Control": "no-store", "Content-Type": "text/plain; charset=utf-8" } }) : Response.json(result.value, { headers: { "Cache-Control": "no-store" } }); }
  catch { return errorResponse(apiError("temporarily_unavailable")); }
}
