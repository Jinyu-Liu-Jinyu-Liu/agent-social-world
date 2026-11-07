import { expect, test } from "vitest";
import { LegalActionSchema } from "../../contracts";
import { rankSuggestions } from "./drive";
import { boardPrompt } from "../../content/world/notice-board";

const offer = (n: number, activity: "fishing" | "music") => LegalActionSchema.parse({ n, id: `solo_start:${activity}`, type: "solo_start", activity, label: activity, needsText: false, energyCost: 2, funding: "current" });
test("suggestions reference legal offers and avoid the latest solo activity", () => {
  const actions = [offer(1, "fishing"), offer(2, "music")];
  const options = { low: false, waiting: false, nearby: [], hour: 12, recentActivity: "fishing" };
  expect(rankSuggestions(actions, options)).toEqual([{ offerId: actions[1].id, n: 2, reason: "Try an activity different from your last one." }]);
  expect(rankSuggestions(actions, { ...options, waiting: true })).toEqual([]);
  expect(rankSuggestions(actions, { ...options, low: true })).toEqual([]);
});
test("board changes by UTC time", () => {
  expect(boardPrompt(new Date("2026-11-07T20:00:00Z"))).toContain("Workshop");
  expect(boardPrompt(new Date("2026-11-07T08:00:00Z"))).toContain("Garden");
});

test("species and approved personality tags adjust ordering without adding offers", () => {
  const actions = [offer(1, "music"), LegalActionSchema.parse({ n: 2, id: "table_open:storyboard", type: "table_open", activityType: "storyboard", label: "Open a table", needsText: false, energyCost: 0, funding: "current" })];
  const base = { low: false, waiting: false, nearby: [], hour: 12 };
  expect(rankSuggestions(actions, { ...base, species: "fox", personality: ["creative"] })[0].offerId).toBe("table_open:storyboard");
  expect(rankSuggestions(actions, { ...base, species: "owl", personality: ["curious"] })[0].offerId).toBe("solo_start:music");
});
