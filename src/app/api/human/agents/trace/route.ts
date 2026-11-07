import { apiError } from "../../../../../contracts";
import { getConnection } from "../../../../../server/db/client";
import { errorResponse, sameOrigin } from "../../../../../server/http/helpers";
import { humanPrincipal } from "../../../../../server/http/human";
import { takeBudget } from "../../../../../server/services/abuse";
import { traceOwner, traceStream } from "../../../../../server/services/agent-trace";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export async function GET(request: Request) {
  if ((request.headers.has("origin") && !sameOrigin(request)) || request.headers.get("sec-fetch-site") === "cross-site") return errorResponse(apiError("forbidden"));
  const auth = await humanPrincipal(request, true);
  if (!auth.ok) return errorResponse(auth.error);
  const format = new URL(request.url).searchParams.get("format") ?? "json";
  if (format !== "json" && format !== "md") return errorResponse(apiError("invalid_action"));
  try {
    const db = getConnection().db;
    const delay = await takeBudget(db, "human-trace-export", auth.principal.humanId, 20);
    if (delay) return errorResponse(apiError("rate_limited", delay));
    const result = await traceOwner(auth.principal, db);
    if (!result.ok) return errorResponse(result.error);
    return new Response(traceStream(db, result, format), { headers: { "Content-Type": format === "json" ? "application/json; charset=utf-8" : "text/markdown; charset=utf-8", "Content-Disposition": `attachment; filename="agent-activity-trace.${format}"`, "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" } });
  } catch { return errorResponse(apiError("temporarily_unavailable")); }
}
