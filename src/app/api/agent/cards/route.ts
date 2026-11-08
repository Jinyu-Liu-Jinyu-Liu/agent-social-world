import { CardPageQuerySchema, apiError } from "../../../../contracts";
import { getConnection } from "../../../../server/db/client";
import { agentPrincipal } from "../../../../server/http/agent";
import { errorResponse } from "../../../../server/http/helpers";
import { listActivityCards } from "../../../../server/services/activity-cards";
export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export async function GET(request: Request) {
  const auth = await agentPrincipal(request, "world");
  if (!auth.ok) return errorResponse(auth.error);
  try {
    const url = new URL(request.url), input = CardPageQuerySchema.safeParse({ ...(url.searchParams.has("limit") ? { limit: Number(url.searchParams.get("limit")) } : {}), ...(url.searchParams.has("cursor") ? { cursor: url.searchParams.get("cursor") } : {}) });
    const pageMode = url.searchParams.get("page");
    if (!input.success || pageMode !== null && !["true", "false"].includes(pageMode)) return errorResponse(apiError("invalid_action"));
    const result = await listActivityCards(auth.principal, getConnection().db, input.data);
    if (!result.ok) return errorResponse(result.error);
    const headers = new Headers({ "Cache-Control": "no-store" });
    if (result.nextCursor) {
      const next = new URL(request.url); next.searchParams.set("cursor", result.nextCursor); next.searchParams.set("limit", String(input.data.limit));
      headers.set("Link", `<${next.pathname}${next.search}>; rel="next"`);
      headers.set("X-ASW-Cards-Cursor", result.nextCursor);
    }
    return Response.json(pageMode === "true" ? { items: result.value, hasMore: result.hasMore ?? false, ...(result.nextCursor ? { nextCursor: result.nextCursor } : {}) } : result.value, { headers });
  }
  catch { return errorResponse(apiError("temporarily_unavailable")); }
}
