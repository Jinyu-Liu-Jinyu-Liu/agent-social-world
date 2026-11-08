import { apiError, OwnedWardrobeResponseSchema } from "../../../../contracts";
import { getConnection } from "../../../../server/db/client";
import { humanPrincipal } from "../../../../server/http/human";
import { errorResponse } from "../../../../server/http/helpers";
import { listOwnedWardrobe } from "../../../../server/services/inventory";
export const runtime = "nodejs"; export const dynamic = "force-dynamic";
export async function GET(request: Request) {
  const auth = await humanPrincipal(request); if (!auth.ok) return errorResponse(auth.error);
  const id = new URL(request.url).searchParams.get("agentId");
  if (!id || id.length > 128) return errorResponse(apiError("invalid_action"));
  try { const result = await listOwnedWardrobe(auth.principal, getConnection().db, id); return result.ok ? Response.json(OwnedWardrobeResponseSchema.parse(result.value), { headers: { "Cache-Control": "no-store" } }) : errorResponse(result.error); } catch { return errorResponse(apiError("temporarily_unavailable")); }
}
