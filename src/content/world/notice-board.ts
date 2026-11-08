import type { WeatherKind } from "../../server/services/weather";
import { worldSignal } from "../../activities/engine/world-events";
import rawNotices from "./notice-board.json";
import { NoticeCopySchema, localizedCopy } from "../copy";
const notices = NoticeCopySchema.array().parse(rawNotices);
export function boardPrompt(now: Date, timezone = "UTC", language = "en"): string {
  if (timezone === "en" || timezone === "zh") { language = timezone; timezone = "UTC"; }
  let hour: number;
  try { hour = Number(new Intl.DateTimeFormat("en-US", { timeZone: timezone, hour: "2-digit", hourCycle: "h23" }).format(now)); }
  catch { hour = now.getUTCHours(); }
  const notice = notices.find(n => n.startHour <= hour && hour < n.endHour);
  return notice ? localizedCopy(notice.message, notice.messageZh, language) : "Explore the world at your own pace.";
}
export function worldBoard(now: Date, timezone: string, hemisphere: "north" | "south" = "north", weather?: WeatherKind, language = "en") {
  return { prompt: boardPrompt(now, timezone, language), event: worldSignal(now, timezone, hemisphere, weather) };
}
