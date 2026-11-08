import { apiError } from "../../../../contracts";
import { getConnection } from "../../../../server/db/client";
import { errorResponse } from "../../../../server/http/helpers";
import { humanPrincipal } from "../../../../server/http/human";
import { getPlazaView } from "../../../../server/services/plaza";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export async function GET(request: Request): Promise<Response> {
  const auth = await humanPrincipal(request);
  if (!auth.ok) return errorResponse(auth.error);
  try {
    const result = await getPlazaView(auth.principal, getConnection().db, { visualSlots: new URL(request.url).searchParams.get("visual_slots") === "1" });
    return result.ok ? Response.json(result.value, { headers: { "Cache-Control": "no-store" } }) : errorResponse(result.error);
  } catch { return errorResponse(apiError("temporarily_unavailable")); }
}
