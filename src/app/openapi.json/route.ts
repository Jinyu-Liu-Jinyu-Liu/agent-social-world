import { openapi } from "../../content/agent-kit/openapi";
import { publicOrigin } from "../../server/config/public-origin";
import { apiError } from "../../contracts";
import { errorResponse } from "../../server/http/helpers";
export const dynamic = "force-dynamic";
export function GET(request?: Request) {
  const origin = publicOrigin()?.origin;
  return origin ? Response.json(openapi(origin, request && new URL(request.url).searchParams.get("audience") === "agent" ? "agent" : "all"), { headers: { "Cache-Control": "no-store" } }) : errorResponse(apiError("temporarily_unavailable"));
}
