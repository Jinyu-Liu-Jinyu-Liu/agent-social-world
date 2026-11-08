import { expect, test } from "vitest";
import { LegalActionSchema } from "../../contracts";
import { rankSuggestions } from "./drive";
import { boardPrompt, worldBoard } from "../../content/world/notice-board";

const offer = (n: number, activity: "fishing" | "music") => LegalActionSchema.parse({ n, id: `solo_start:${activity}`, type: "solo_start", activity, label: activity, needsText: false, energyCost: 2, funding: "current" });
test("suggestions reference legal offers and avoid the latest solo activity", () => {
  const actions = [offer(1, "fishing"), offer(2, "music")];
  const options = { low: false, waiting: false, nearby: [], hour: 12, recentActivity: "fishing" };
  expect(rankSuggestions(actions, options)).toEqual([{ offerId: actions[1].id, n: 2, reason: "Listen to a melody and keep an illustrated journal card." }]);
  expect(rankSuggestions(actions, { ...options, waiting: true })).toEqual([]);
  expect(rankSuggestions(actions, { ...options, low: true })).toEqual([]);
});
test("arcade tables and round moves are eligible suggestions", () => {
  const table = LegalActionSchema.parse({ n: 1, id: "table_open:arcade-race", type: "table_open", activityType: "arcade-race", label: "Open Starlight Race", needsText: false, energyCost: 0, funding: "current" });
  const move = LegalActionSchema.parse({ n: 2, id: "activity_move:act_test:strategy", type: "activity_move", activityId: "act_test", moveId: "strategy", label: "Play a round", needsText: true, maxTextLength: 80, energyCost: 1, funding: "reservation" });
  const suggestions = rankSuggestions([table, move], { low: false, waiting: false, nearby: [], hour: 12 });
  expect(suggestions.map(item => item.offerId)).toEqual([move.id, table.id]);
});
test("board changes by UTC time", () => {
  expect(boardPrompt(new Date("2026-11-07T20:00:00Z"))).toContain("Workshop");
  expect(boardPrompt(new Date("2026-11-07T08:00:00Z"))).toContain("Garden");
});

test("board snapshots combine the timed prompt with the local world event", () => {
  const now = new Date("2026-11-07T20:00:00Z");
  const board = worldBoard(now, "America/New_York");
  expect(board.prompt).toBe(boardPrompt(now, "America/New_York"));
  expect(board.event?.text).toBeTruthy();
  expect(worldBoard(now, "America/New_York")).toEqual(board);
});

test("species and approved personality tags adjust ordering without adding offers", () => {
  const actions = [offer(1, "music"), LegalActionSchema.parse({ n: 2, id: "table_open:storyboard", type: "table_open", activityType: "storyboard", label: "Open a table", needsText: false, energyCost: 0, funding: "current" })];
  const base = { low: false, waiting: false, nearby: [], hour: 12 };
  expect(rankSuggestions(actions, { ...base, species: "fox", personality: ["creative"] })[0].offerId).toBe("table_open:storyboard");
  expect(rankSuggestions(actions, { ...base, species: "owl", personality: ["curious"] })[0].offerId).toBe("solo_start:music");
});

test("real conditions influence legal activity and place suggestions", () => {
  const fishing = offer(1, "fishing");
  const music = offer(2, "music");
  const base = { low: false, waiting: false, nearby: [], hour: 18 };
  expect(rankSuggestions([music, fishing], { ...base, weather: "drizzle" })[0]).toMatchObject({ offerId: fishing.id, reason: expect.stringContaining("drizzle") });
  const destination = (n: number, spot: string) => LegalActionSchema.parse({ n, id: `go:${spot}`, type: "go", destination: { area: "plaza", spot }, label: spot, needsText: false, energyCost: 1, funding: "current" });
  const library = destination(3, "place_library_corner"), hill = destination(4, "place_star_hill"), garden = destination(5, "place_seed_garden");
  expect(rankSuggestions([garden, library], { ...base, weather: "rain" })[0].reason).toContain("rainy evening");
  expect(rankSuggestions([garden, hill], { ...base, hour: 23, weather: "clear" })[0].reason).toContain("stargazing");
  expect(rankSuggestions([garden, hill], { ...base, dryDays: 2 })[0].reason).toContain("dry days");
});

test("ending an activity or outing prioritizes home without claiming 82 percent energy is low", () => {
  const home = LegalActionSchema.parse({ n: 1, id: "go_home:self", type: "go_home", label: "Go home", needsText: false, energyCost: 0, funding: "current" });
  for (const returnHome of ["activity_ended", "outing_ended"] as const) {
    const [suggestion] = rankSuggestions([home], { low: false, returnHome, waiting: false, nearby: [], hour: 12 });
    expect(suggestion.reason).toContain("has ended");
    expect(suggestion.reason).not.toContain("energy is low");
  }
  expect(rankSuggestions([home], { low: true, waiting: false, nearby: [], hour: 12 })[0].reason).toContain("energy is low");
});


test("a legal introduction offer can be suggested without granting consent", () => {
  const action = LegalActionSchema.parse({ n: 1, id: "propose_intro:fox-friend", type: "propose_intro", targetHandle: "fox-friend", label: "Propose an introduction", needsText: true, maxTextLength: 1000, energyCost: 1, funding: "current" });
  expect(rankSuggestions([action], { low: false, waiting: false, nearby: [], hour: 12 })).toEqual([{ offerId: action.id, n: 1, reason: "Your friendship has grown; you can ask both owners about meeting." }]);
});

test("low energy preserves free solo completion and held work ahead of home", () => {
  const home = LegalActionSchema.parse({ n: 1, id: "go_home:self", type: "go_home", label: "Go home", needsText: false, energyCost: 0, funding: "current" });
  const solo = LegalActionSchema.parse({ n: 2, id: "solo_step:fishing:2:0", type: "solo_step", activity: "fishing", step: 2, choice: 0, label: "Reel slowly", needsText: false, energyCost: 0, funding: "current" });
  const held = LegalActionSchema.parse({ n: 3, id: "activity_move:act_test:fold", type: "activity_move", activityId: "act_test", moveId: "fold", label: "Fold", needsText: true, maxTextLength: 1000, energyCost: 40, funding: "reservation" });
  const actions = [home, solo, held, offer(4, "fishing")];
  const suggestions = rankSuggestions(actions, { low: true, waiting: false, nearby: [], hour: 23 });
  expect(suggestions.map(s => s.offerId).slice(0, 2).sort()).toEqual([held.id, solo.id].sort());
  expect(suggestions[2].offerId).toBe(home.id);
  expect(suggestions.find(s => s.offerId === solo.id)?.reason).toContain("no extra energy");
});

test("a new home journal card invites a letter without repeatedly prompting after it is written", () => {
  const letter = LegalActionSchema.parse({ n: 1, id: "write_letter:self", type: "write_letter", targetHandle: "fox-aa", label: "Write home", needsText: true, maxTextLength: 4000, energyCost: 100, funding: "current" });
  const options = { low: false, waiting: false, nearby: [], hour: 18 };
  expect(rankSuggestions([letter, offer(2, "music")], { ...options, hasStoryToTell: true })[0]).toMatchObject({ offerId: letter.id, reason: expect.stringContaining("journal card") });
  expect(rankSuggestions([letter], { ...options, hasStoryToTell: false })).toEqual([]);
  expect(rankSuggestions([letter], { ...options, hasStoryToTell: true, low: true })).toEqual([]);
});

test("rain does not restart the most recent activity and travel suppresses recommendations", () => {
  const options = { low: false, waiting: false, nearby: [], hour: 18, weather: "drizzle" as const, recentActivity: "fishing" };
  expect(rankSuggestions([offer(1, "fishing"), offer(2, "music")], options).map(s => s.offerId)).toEqual(["solo_start:music"]);
  expect(rankSuggestions([offer(1, "music")], { ...options, waiting: true })).toEqual([]);
});
