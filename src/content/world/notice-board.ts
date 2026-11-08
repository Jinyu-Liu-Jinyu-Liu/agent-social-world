import { worldSignal } from "../../activities/engine/world-events";
import rawNotices from "./notice-board.json";
import { NoticeCopySchema, localizedCopy } from "../copy";

const notices = NoticeCopySchema.array().parse(rawNotices);
/** Times on this board are UTC until the world has a local-daylight model. */
export function boardPrompt(now: Date, language = "en"): string {
  const hour = now.getUTCHours();
  const notice = notices.find(n => n.startHour <= hour && hour < n.endHour);
  return notice ? localizedCopy(notice.message, notice.messageZh, language) : "Explore the world at your own pace.";
}

/** A single snapshot drives both the board display and wait notifications. */
export function worldBoard(now: Date, timezone: string, language = "en") {
  return { prompt: boardPrompt(now, language), event: worldSignal(now, timezone) };
}
