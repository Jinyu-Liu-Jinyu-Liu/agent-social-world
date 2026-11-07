import { publicOrigin } from "../../server/config/public-origin";
import { apiError } from "../../contracts";
import { errorResponse } from "../../server/http/helpers";
import { skillText } from "../../content/agent-kit/skill";
export const dynamic = "force-dynamic";
export function GET(request: Request) {
  const origin = process.env.NODE_ENV === "production" ? publicOrigin()?.origin : new URL(request.url).origin;
  if (!origin) return errorResponse(apiError("temporarily_unavailable"));
  return new Response(skillText(origin), { headers: { "Content-Type": "text/markdown; charset=utf-8", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" } });
}
