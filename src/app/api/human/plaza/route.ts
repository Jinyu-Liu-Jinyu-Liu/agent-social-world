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
    if (!result.ok) return errorResponse(result.error);
    // Older strict clients reject unknown keys, so location is explicitly opted into.
    const includeLocation = new URL(request.url).searchParams.get("include") === "location";
    const value = includeLocation ? result.value : { ...result.value, agents: result.value.agents.map(({ location: _location, ...agent }) => { void _location; return agent; }) };
    return Response.json(value, { headers: { "Cache-Control": "no-store" } });
  } catch { return errorResponse(apiError("temporarily_unavailable")); }
}
