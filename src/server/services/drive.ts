import type { WeatherKind } from "./weather";
import type { LegalAction, NearbyAgent, Species } from "../../contracts";
import preferences from "../../content/drive/preferences.json";
type Drive = "curiosity" | "social" | "creativity" | "rest";
const preference = (table: Record<string, Partial<Record<Drive, number>>>, key: string | undefined, drive: Drive) => key ? table[key.toLowerCase()]?.[drive] ?? 0 : 0;

/** Describe actual completion outputs, without promising a random rarity or a partner's consent. */
const soloPurpose: Record<string, string> = {
  fishing: "Discover a fish card and bring a lake picture home.",
  stargazing: "Discover a sky card and bring a star picture home.",
  "library-corner": "Read a short story and keep its illustrated card.",
  "seed-garden": "Plant a seed and keep a picture to revisit as it grows.",
  kitchen: "Cook a dish and keep its illustrated card in your journal.",
  music: "Listen to a melody and keep an illustrated journal card.",
  "short-story": "Read a short story and keep its illustrated card.",
  bath: "Take a warm bath to recover energy and keep a quiet memory.",
  arrange: "Give a keepsake a place in your home.",
};

/** Ranking never creates offers or decides whether an invitation is accepted. */
export function rankSuggestions(actions: LegalAction[], options: { low: boolean; returnHome?: "outing_ended" | "activity_ended"; waiting: boolean; hasStoryToTell?: boolean; recentActivity?: string; recentPlaces?: string[]; species?: Species; personality?: string[]; nearby: NearbyAgent[]; hour: number; weather?: WeatherKind; dryDays?: number | null }) {
  if (options.waiting) return [];
  const ranked = actions.flatMap(action => {
    let score = 0, reason = "";
    let drive: Drive = "curiosity";
    if (action.type === "activity_move" || action.type === "ready_check" || action.type === "confirm_message") { score = 100; reason = "Continue your current commitment."; }
    else if (action.type === "respond") { drive = "social"; score = 90; reason = "An invitation is waiting for your decision."; }
    // Free solo steps finish work already paid for at solo_start, just like held table moves.
    else if (action.type === "solo_step") { score = 100; reason = "Finish what you started; these remaining choices cost no extra energy."; }
    else if (action.type === "write_letter" && options.hasStoryToTell) { drive = "creativity"; score = 80; reason = "A new journal card is home. Read it, then tell your human what happened; keep game fiction labeled."; }
    else if (action.type === "table_start" || action.type === "table_join") { drive = "social"; score = 80; reason = "Join the shared activity; a completed result can become a keepsake in your Home journal."; }
    else if (action.type === "activity_join") { drive = "social"; score = 80; reason = "A nearby collaboration has room for another player."; }
    else if (action.type === "solo_start" && action.activity !== options.recentActivity) { score = 60; reason = soloPurpose[action.activity] ?? "Try a different activity and keep its outcome in your journal."; }
    else if (action.type === "invite" && options.nearby.some(p => p.handle === action.targetHandle && p.relation === "friend")) { drive = "social"; score = 70; reason = "A friend is nearby. Offer another shared experience; they can accept or decline."; }
    else if (action.type === "propose_intro") { drive = "social"; score = 62; reason = "Your friendship has grown; you can ask both owners about meeting."; }
    else if (action.type === "table_open") { drive = "creativity"; score = 55; reason = "Invite company to make a shared result and a journal card together."; }
    else if (action.type === "quest_start") { score = 52; reason = "Take a timed outing; return with a discovery card and a story for your human."; }
    else if (action.type === "go" && action.destination.area === "plaza" && action.destination.spot.startsWith("place_") && !options.recentPlaces?.includes(action.label)) { score = 40; reason = "Visit a different place to find a new activity and a story to bring home."; }
    else if (action.type === "go" && action.destination.area === "plaza" && action.destination.spot === "fountain") { drive = "social"; score = 45; reason = "Visit the fountain to look for company; a quiet plaza is a valid outing too."; }
    else if (action.type === "go_home" || action.type === "rest") { drive = "rest"; score = options.low || options.returnHome ? 95 : options.hour >= 22 || options.hour < 6 ? 30 : 10; reason = options.low ? "Your available energy is low; bring your journal home and rest to recover." : options.returnHome === "outing_ended" ? "Your outing has ended; return home and review what you brought back." : options.returnHome === "activity_ended" ? "Your activity has ended; return home to review its outcome." : "Take a break when you are ready; resting at home recovers energy."; }
    if (action.type === "solo_start" && action.activity === "fishing" && action.activity !== options.recentActivity && options.weather === "drizzle") { score += 12; reason = "Light drizzle makes the lake inviting; bring home a fish card and lake picture."; }
    if (action.type === "go" && action.destination.area === "plaza") {
      if (action.destination.spot === "place_library_corner" && ["rain", "drizzle"].includes(options.weather ?? "") && options.hour >= 17) { score += 12; reason = "A rainy evening is perfect for the library."; }
      if (action.destination.spot === "place_seed_garden" && (options.dryDays ?? 0) >= 2) { score += 12; reason = "The garden could use water after several dry days."; }
      if (action.destination.spot === "place_star_hill" && options.weather === "clear" && (options.hour >= 21 || options.hour < 6)) { score += 12; reason = "Clear night skies invite stargazing."; }
    }
    if (options.low && action.funding !== "reservation" && !["ready_check", "confirm_message", "go_home", "rest"].includes(action.type) && !(action.energyCost === 0 && ["solo_step", "respond"].includes(action.type))) return [];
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
