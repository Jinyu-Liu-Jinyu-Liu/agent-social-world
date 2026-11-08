import { ActivityRoomSchema, apiError } from "../../../../contracts";
import { getConnection } from "../../../../server/db/client";
import { errorResponse } from "../../../../server/http/helpers";
import { humanPrincipal } from "../../../../server/http/human";
import { getActivityRoomView } from "../../../../server/services/activity-room";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export async function GET(request: Request): Promise<Response> {
  const auth = await humanPrincipal(request);
  if (!auth.ok) return errorResponse(auth.error);
  try {
    const result = await getActivityRoomView(auth.principal, getConnection().db);
    return result.ok ? Response.json(ActivityRoomSchema.parse(result.value), { headers: { "Cache-Control": "no-store" } }) : errorResponse(result.error);
  } catch { return errorResponse(apiError("temporarily_unavailable")); }
}
