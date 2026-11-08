import { apiError, DailyBoardSchema } from "../../../../contracts";
import { getConnection } from "../../../../server/db/client";
import { humanPrincipal } from "../../../../server/http/human";
import { errorResponse } from "../../../../server/http/helpers";
import { dailyBoard } from "../../../../server/services/daily-progress";
export const dynamic = "force-dynamic";
export async function GET(request: Request) {
 const auth = await humanPrincipal(request); if (!auth.ok) return errorResponse(auth.error);
 try { return Response.json(DailyBoardSchema.parse(await dailyBoard(getConnection().db, auth.principal.humanId)), { headers: { "Cache-Control": "no-store" } }); }
 catch { return errorResponse(apiError("temporarily_unavailable")); }
}
