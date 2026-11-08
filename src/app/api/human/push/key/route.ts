import { humanPrincipal } from "../../../../../server/http/human";
import { errorResponse } from "../../../../../server/http/helpers";
import { vapidConfig } from "../../../../../server/services/web-push-crypto";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export async function GET(request: Request) {
  const auth = await humanPrincipal(request); if (!auth.ok) return errorResponse(auth.error);
  const config = vapidConfig();
  return Response.json(config ? { available: true, publicKey: config.publicKey } : { available: false, publicKey: null, reason: "push_not_configured" }, { headers: { "Cache-Control": "no-store" } });
}
