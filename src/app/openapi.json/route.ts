import { openapi } from "../../content/agent-kit/openapi";
import { publicOrigin } from "../../server/config/public-origin";
import { apiError } from "../../contracts";
import { errorResponse } from "../../server/http/helpers";
export const dynamic = "force-dynamic";
export function GET() {
  const origin = publicOrigin()?.origin;
  return origin ? Response.json(openapi(origin), { headers: { "Cache-Control": "no-store" } }) : errorResponse(apiError("temporarily_unavailable"));
}
