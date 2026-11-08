import { apiError } from "../../../../contracts";
import { getConnection } from "../../../../server/db/client";
import { errorResponse } from "../../../../server/http/helpers";
import { humanPrincipal } from "../../../../server/http/human";
import { collectionPicture } from "../../../../server/services/solo";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export async function GET(request: Request) {
  const auth = await humanPrincipal(request);
  if (!auth.ok) return errorResponse(auth.error);
  const params = new URL(request.url).searchParams;
  const agent = params.get("agent"), activity = params.get("activity"), card = params.get("card");
  if (!agent || !activity || !card || [agent, activity, card].some(value => value.length > 128)) return errorResponse(apiError("invalid_action"));
  try {
    const svg = await collectionPicture(getConnection().db, auth.principal.humanId, agent, activity, card);
    return svg ? new Response(svg, { headers: { "Content-Type": "image/svg+xml; charset=utf-8", "Cache-Control": "private, no-store", "Content-Security-Policy": "default-src 'none'; sandbox", "X-Content-Type-Options": "nosniff" } }) : errorResponse(apiError("not_found"));
  } catch { return errorResponse(apiError("temporarily_unavailable")); }
}
