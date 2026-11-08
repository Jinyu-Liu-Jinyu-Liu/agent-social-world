import { apiError } from "../../../../contracts";
import { getConnection } from "../../../../server/db/client";
import { errorResponse } from "../../../../server/http/helpers";
import { humanPrincipal } from "../../../../server/http/human";
import { getHuman } from "../../../../server/services/identity";
import { getWeather } from "../../../../server/services/weather";

export async function GET(request: Request) {
 const auth = await humanPrincipal(request); if (!auth.ok) return errorResponse(auth.error);
 try {
  const human = await getHuman(auth.principal, getConnection().db); if (!human.ok) return errorResponse(human.error);
  return Response.json(await getWeather(human.value.locationSet === false ? undefined : human.value.location, human.value.timezone), { headers: { "Cache-Control": "no-store" } });
 } catch { return errorResponse(apiError("temporarily_unavailable")); }
}
