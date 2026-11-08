import { apiError } from "../../../../contracts";
import { getConnection } from "../../../../server/db/client";
import { errorResponse } from "../../../../server/http/helpers";
import { handleStripeEvent } from "../../../../server/services/payments";
export const runtime = "nodejs"; export const dynamic = "force-dynamic";
export async function POST(request: Request) {
  try { const result = await handleStripeEvent(getConnection().db, await request.text(), request.headers.get("stripe-signature") ?? ""); return result.ok ? Response.json({ received: true }) : errorResponse(result.error); } catch { return errorResponse(apiError("temporarily_unavailable")); }
}
