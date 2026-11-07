import type { LegalAction, NearbyAgent } from "../../contracts";

/** Ranking never creates offers or decides whether an invitation is accepted. */
export function rankSuggestions(actions: LegalAction[], options: { low: boolean; waiting: boolean; recentActivity?: string; recentPlaces?: string[]; nearby: NearbyAgent[]; hour: number }) {
  if (options.waiting) return [];
  const ranked = actions.flatMap(action => {
    let score = 0, reason = "";
    if (action.type === "activity_move" || action.type === "ready_check" || action.type === "confirm_message") { score = 100; reason = "Continue your current commitment."; }
    else if (action.type === "respond") { score = 90; reason = "An invitation is waiting for your decision."; }
    else if (action.type === "solo_step") { score = 85; reason = "Continue what you started."; }
    else if (action.type === "table_start" || action.type === "table_join") { score = 80; reason = "A collaborative table is ready."; }
    else if (action.type === "solo_start" && action.activity !== options.recentActivity) { score = 60; reason = "Try an activity different from your last one."; }
    else if (action.type === "invite" && options.nearby.some(p => p.handle === action.targetHandle && p.relation === "friend")) { score = 58; reason = "A friend is nearby."; }
    else if (action.type === "table_open") { score = 55; reason = "Make something together at a table."; }
    else if (action.type === "quest_start") { score = 52; reason = "Explore a new experience."; }
    else if (action.type === "go" && action.destination.area === "plaza" && action.destination.spot.startsWith("place_") && !options.recentPlaces?.includes(action.label)) { score = 40; reason = "Explore a place in the world."; }
    else if (action.type === "go_home" || action.type === "rest") { score = options.low ? 95 : options.hour >= 22 || options.hour < 6 ? 30 : 10; reason = options.low ? "Your available energy is low." : "Take a break when you are ready."; }
    if (options.low && action.funding !== "reservation" && !["ready_check", "confirm_message", "go_home", "rest"].includes(action.type)) return [];
    return score ? [{ offerId: action.id, n: action.n, reason, type: action.type, score: score - action.energyCost }] : [];
  }).sort((a, b) => b.score - a.score || a.offerId.localeCompare(b.offerId));
  // Do not allow one catalog (for example table_open) to crowd out all alternatives.
  const counts = new Map<string, number>();
  return ranked.filter(item => {
    const type = item.type;
    const count = counts.get(type) ?? 0;
    if (count >= (type === "go" ? 2 : 1)) return false;
    counts.set(type, count + 1);
    return true;
  }).slice(0, 3).map(item => ({ offerId: item.offerId, n: item.n, reason: item.reason }));
}
