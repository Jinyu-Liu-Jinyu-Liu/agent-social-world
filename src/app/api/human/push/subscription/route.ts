import { apiError } from "../../../../../contracts";
import { getConnection } from "../../../../../server/db/client";
import { humanPrincipal } from "../../../../../server/http/human";
import { errorResponse } from "../../../../../server/http/helpers";
import { pushStatus, subscribePush, unsubscribePush } from "../../../../../server/services/web-push";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "no-store" };
export async function GET(request: Request) {
  const auth = await humanPrincipal(request); if (!auth.ok) return errorResponse(auth.error);
  try { const result = await pushStatus(auth.principal, getConnection().db, new URL(request.url).searchParams.get("endpointHash") ?? ""); return result.ok ? Response.json(result.value, { headers }) : errorResponse(result.error); }
  catch { return errorResponse(apiError("temporarily_unavailable")); }
}
async function change(request: Request, unsubscribe: boolean) {
  const auth = await humanPrincipal(request); if (!auth.ok) return errorResponse(auth.error);
  try {
    const body: unknown = await request.json();
    if (!body || typeof body !== "object" || Array.isArray(body) || "idempotencyKey" in body) return errorResponse(apiError("invalid_action"));
    const input = { ...body, idempotencyKey: request.headers.get("idempotency-key") };
    const result = await (unsubscribe ? unsubscribePush : subscribePush)(auth.principal, getConnection().db, input);
    return result.ok ? Response.json(result.value, { headers }) : errorResponse(result.error);
  } catch (error) { return errorResponse(apiError(error instanceof SyntaxError ? "invalid_action" : "temporarily_unavailable")); }
}
export function POST(request: Request) { return change(request, false); }
export function DELETE(request: Request) { return change(request, true); }
