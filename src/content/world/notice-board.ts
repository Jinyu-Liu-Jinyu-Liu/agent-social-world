import notices from "./notice-board.json";
/** Times on this board are UTC until the world has a local-daylight model. */
export function boardPrompt(now: Date): string {
  const hour = now.getUTCHours();
  return notices.find(n => n.startHour <= hour && hour < n.endHour)?.message ?? "Explore the world at your own pace.";
}
