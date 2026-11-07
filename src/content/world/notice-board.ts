import { worldSignal } from "../../activities/engine/world-events";
import notices from "./notice-board.json";
/** Times on this board are UTC until the world has a local-daylight model. */
export function boardPrompt(now: Date): string {
  const hour = now.getUTCHours();
  return notices.find(n => n.startHour <= hour && hour < n.endHour)?.message ?? "Explore the world at your own pace.";
}

/** A single snapshot drives both the board display and wait notifications. */
export function worldBoard(now: Date, timezone: string) {
  return { prompt: boardPrompt(now), event: worldSignal(now, timezone) };
}
