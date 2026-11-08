import { humanPrincipal } from "../../../../../server/http/human";
import { errorResponse } from "../../../../../server/http/helpers";
import { vapidConfig } from "../../../../../server/services/web-push-crypto";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export async function GET(request: Request) {
  const auth = await humanPrincipal(request); if (!auth.ok) return errorResponse(auth.error);
  const config = vapidConfig();
  return Response.json({ available: false, publicKey: config?.publicKey ?? null, reason: config ? "subscription_storage_unavailable" : "push_not_configured" }, { headers: { "Cache-Control": "no-store" } });
}
