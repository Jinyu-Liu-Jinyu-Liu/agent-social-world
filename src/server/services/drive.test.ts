import { expect, test } from "vitest";
import { LegalActionSchema } from "../../contracts";
import { rankSuggestions } from "./drive";
import { boardPrompt, worldBoard } from "../../content/world/notice-board";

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

test("board snapshots combine the timed prompt with the local world event", () => {
  const now = new Date("2026-11-07T20:00:00Z");
  const board = worldBoard(now, "America/New_York");
  expect(board.prompt).toBe(boardPrompt(now));
  expect(board.event?.text).toBeTruthy();
  expect(worldBoard(now, "America/New_York")).toEqual(board);
});
