import { scheduleWakeDelivery } from "../../../../server/http/wake-after";
import { apiError } from "../../../../contracts";
import { getConnection } from "../../../../server/db/client";
import { errorResponse } from "../../../../server/http/helpers";
import { humanPrincipal } from "../../../../server/http/human";
import { getHumanHome } from "../../../../server/services/home";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export async function GET(request: Request) {
  scheduleWakeDelivery();
  const auth = await humanPrincipal(request); if (!auth.ok) return errorResponse(auth.error);
  try { const result = await getHumanHome(auth.principal, getConnection().db); return result.ok ? Response.json(result.value, { headers: { "Cache-Control": "no-store" } }) : errorResponse(result.error); }
  catch { return errorResponse(apiError("temporarily_unavailable")); }
}
