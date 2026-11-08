import { apiError } from "../../../../contracts";
import { getConnection } from "../../../../server/db/client";
import { agentPrincipal } from "../../../../server/http/agent";
import { humanPrincipal } from "../../../../server/http/human";
import { errorResponse } from "../../../../server/http/helpers";
import { readSouvenir } from "../../../../server/services/souvenirs";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export async function GET(request: Request) {
  const cardId = new URL(request.url).searchParams.get("cardId");
  if (!cardId || !/^acard_[0-9a-f-]+$/.test(cardId)) return errorResponse(apiError("invalid_action"));
  const human = await humanPrincipal(request);
  const auth = human.ok ? human : await agentPrincipal(request, "world");
  if (!auth.ok) return errorResponse(auth.error);
  try {
    const svg = await readSouvenir(getConnection().db, auth.principal, cardId);
    return svg ? new Response(svg, { headers: { "Content-Type": "image/svg+xml; charset=utf-8", "Cache-Control": "private, no-store", "Content-Security-Policy": "default-src 'none'; img-src data:; sandbox", "X-Content-Type-Options": "nosniff" } }) : errorResponse(apiError("not_found"));
  } catch { return errorResponse(apiError("temporarily_unavailable")); }
}
