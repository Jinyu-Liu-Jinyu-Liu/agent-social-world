import type { WeatherKind } from "../../server/services/weather";
import { worldSignal } from "../../activities/engine/world-events";
import notices from "./notice-board.json";
/** Board prompts change on the owner’s local clock. */
export function boardPrompt(now: Date, timezone = "UTC"): string {
  let hour: number;
  try { hour = Number(new Intl.DateTimeFormat("en-US", { timeZone: timezone, hour: "2-digit", hourCycle: "h23" }).format(now)); }
  catch { hour = now.getUTCHours(); }
  return notices.find(n => n.startHour <= hour && hour < n.endHour)?.message ?? "Explore the world at your own pace.";
}

/** A single snapshot drives both the board display and wait notifications. */
export function worldBoard(now: Date, timezone: string, hemisphere: "north" | "south" = "north", weather?: WeatherKind) {
  return { prompt: boardPrompt(now, timezone), event: worldSignal(now, timezone, hemisphere, weather) };
}
