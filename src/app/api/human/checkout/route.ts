import { apiError, CheckoutSchema } from "../../../../contracts";
import { getConnection } from "../../../../server/db/client";
import { humanPrincipal } from "../../../../server/http/human";
import { errorResponse } from "../../../../server/http/helpers";
import { checkout } from "../../../../server/services/payments";
export const runtime = "nodejs"; export const dynamic = "force-dynamic";
export async function POST(request: Request) {
  const auth = await humanPrincipal(request); if (!auth.ok) return errorResponse(auth.error);
  try { const parsed = CheckoutSchema.safeParse(await request.json()); if (!parsed.success) return errorResponse(apiError("invalid_action")); const origin = process.env.APP_BASE_URL ?? new URL(request.url).origin; const result = await checkout(auth.principal, getConnection().db, parsed.data, origin); return result.ok ? Response.json(result.value) : errorResponse(result.error); } catch { return errorResponse(apiError("temporarily_unavailable")); }
}
