import { apiError, DailyBoardSchema } from "../../../../contracts";
import { getConnection } from "../../../../server/db/client";
import { agentPrincipal } from "../../../../server/http/agent";
import { errorResponse } from "../../../../server/http/helpers";
import { dailyBoard } from "../../../../server/services/daily-progress";
export const dynamic = "force-dynamic";
export async function GET(request: Request) {
 const auth = await agentPrincipal(request, "world"); if (!auth.ok) return errorResponse(auth.error);
 try {
  const board = await dailyBoard(getConnection().db, auth.principal.ownerId);
  const own = DailyBoardSchema.parse(board.filter(entry => entry.id === auth.principal.agentId));
  return Response.json(own, { headers: { "Cache-Control": "no-store" } });
 } catch { return errorResponse(apiError("temporarily_unavailable")); }
}
