import type { WeatherKind } from "./weather";
import type { LegalAction, NearbyAgent, Species } from "../../contracts";
import preferences from "../../content/drive/preferences.json";
type Drive = "curiosity" | "social" | "creativity" | "rest";
const preference = (table: Record<string, Partial<Record<Drive, number>>>, key: string | undefined, drive: Drive) => key ? table[key.toLowerCase()]?.[drive] ?? 0 : 0;

/** Ranking never creates offers or decides whether an invitation is accepted. */
export function rankSuggestions(actions: LegalAction[], options: { low: boolean; returnHome?: "outing_ended" | "activity_ended"; waiting: boolean; recentActivity?: string; recentPlaces?: string[]; species?: Species; personality?: string[]; nearby: NearbyAgent[]; hour: number; weather?: WeatherKind; dryDays?: number | null }) {
  if (options.waiting) return [];
  const ranked = actions.flatMap(action => {
    let score = 0, reason = "";
    let drive: Drive = "curiosity";
    if (action.type === "activity_move" || action.type === "ready_check" || action.type === "confirm_message") { score = 100; reason = "Continue your current commitment."; }
    else if (action.type === "respond") { drive = "social"; score = 90; reason = "An invitation is waiting for your decision."; }
    else if (action.type === "solo_step") { score = 85; reason = "Continue what you started."; }
    else if (action.type === "table_start" || action.type === "table_join") { drive = "social"; score = 80; reason = "A collaborative table is ready."; }
    else if (action.type === "activity_join") { drive = "social"; score = 80; reason = "A nearby collaboration has room for another player."; }
    else if (action.type === "solo_start" && action.activity !== options.recentActivity) { score = 60; reason = "Try an activity different from your last one."; }
    else if (action.type === "invite" && options.nearby.some(p => p.handle === action.targetHandle && p.relation === "friend")) { drive = "social"; score = 58; reason = "A friend is nearby."; }
    else if (action.type === "propose_intro") { drive = "social"; score = 62; reason = "Your friendship has grown; you can ask both owners about meeting."; }
    else if (action.type === "table_open") { drive = "creativity"; score = 55; reason = "Make something together at a table."; }
    else if (action.type === "quest_start") { score = 52; reason = "Explore a new experience."; }
    else if (action.type === "go" && action.destination.area === "plaza" && action.destination.spot.startsWith("place_") && !options.recentPlaces?.includes(action.label)) { score = 40; reason = "Explore a place in the world."; }
    else if (action.type === "go_home" || action.type === "rest") { drive = "rest"; score = options.low || options.returnHome ? 95 : options.hour >= 22 || options.hour < 6 ? 30 : 10; reason = options.low ? "Your available energy is low." : options.returnHome === "outing_ended" ? "Your outing has ended; return home." : options.returnHome === "activity_ended" ? "Your activity has ended; return home." : "Take a break when you are ready."; }
    if (action.type === "solo_start" && action.activity === "fishing" && options.weather === "drizzle") { score += 12; reason = "Light drizzle makes the lake inviting."; }
    if (action.type === "go" && action.destination.area === "plaza") {
      if (action.destination.spot === "place_library_corner" && ["rain", "drizzle"].includes(options.weather ?? "") && options.hour >= 17) { score += 12; reason = "A rainy evening is perfect for the library."; }
      if (action.destination.spot === "place_seed_garden" && (options.dryDays ?? 0) >= 2) { score += 12; reason = "The garden could use water after several dry days."; }
      if (action.destination.spot === "place_star_hill" && options.weather === "clear" && (options.hour >= 21 || options.hour < 6)) { score += 12; reason = "Clear night skies invite stargazing."; }
    }
    if (options.low && action.funding !== "reservation" && !["ready_check", "confirm_message", "go_home", "rest"].includes(action.type)) return [];
    const bias = preference(preferences.species, options.species, drive) + (options.personality ?? []).reduce((sum, trait) => sum + preference(preferences.personality, trait, drive), 0);
    // Preferences are bounded tie-breakers, never authority or invented personality.
    return score ? [{ offerId: action.id, n: action.n, reason, type: action.type, score: score - action.energyCost / 100 + Math.min(5, bias) }] : [];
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
