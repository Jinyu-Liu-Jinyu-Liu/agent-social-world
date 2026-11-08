import { getWeather, weatherLine } from "../../../../server/services/weather";
import { localizedCopy } from "../../../../content/copy";
import { worldBoard } from "../../../../content/world/notice-board";
import { getConnection } from "../../../../server/db/client";
import { humanPrincipal } from "../../../../server/http/human";
import { errorResponse } from "../../../../server/http/helpers";
import { apiError } from "../../../../contracts";
import { getHuman } from "../../../../server/services/identity";

export async function GET(request: Request) {
  const auth = await humanPrincipal(request);
  if (!auth.ok) return errorResponse(auth.error);
  try {
    const human = await getHuman(auth.principal, getConnection().db);
    if (!human.ok) return errorResponse(human.error);
    const language = new URL(request.url).searchParams.get("language") === "zh" ? "zh" : "en";
    const now = new Date();
    const weather = await getWeather(human.value.location.label, human.value.timezone);
    const board = worldBoard(now, weather.timezone, weather.hemisphere, weather.kind, language);
    return Response.json({ prompt: board.prompt, weather: weatherLine(weather, now), event: board.event ? localizedCopy(board.event.text, board.event.textZh, language) : null }, { headers: { "Cache-Control": "no-store" } });
  } catch { return errorResponse(apiError("temporarily_unavailable")); }
}
