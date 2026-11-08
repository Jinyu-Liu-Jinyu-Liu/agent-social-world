// @vitest-environment jsdom
import { createElement } from "react";
import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { WatchTable } from "./watch-table";

vi.mock("../../lib/api/use-live", () => ({ useLive: (_fn: unknown, section: string) => {
  if (section === "plaza") return { loading: false, refresh: vi.fn(), data: { agents: [] } };
  if (section === "home") return { loading: false, refresh: vi.fn(), data: undefined };
  expect(section).toBe("activity-room");
  return { loading: false, refresh: vi.fn(), data: { agents: [{ agentId: "agt_a", handle: "fox", species: "cat", petLook: 3, own: false, x: 0, y: 0 }], sessions: [{ id: "act_a", type: "moonlight-village", title: "Moonlight Village", phase: "exchanging", seats: 1, maxSeats: 6, participants: ["agt_a"], linesAllowed: true, lines: [], watchers: 2, moves: [{ label: "Draw", completed: 1, total: 2 }], votes: [{ label: "Vote", totals: [{ choice: "@fox", count: 2 }] }], result: "The village won.", canvas: { pack: "guess-drawing", round: 1, rounds: 2, prompt: "Draw", svg: "<svg></svg>", captions: [], guide: [], scores: [{ player: 1, score: 3 }] } }] } };
} }));
afterEach(cleanup);
test("watching uses the human live projection and offers no game controls", () => {
  render(createElement(WatchTable, { id: "act_a" }));
  expect(screen.getByText("Moonlight Village")).toBeTruthy();
  expect(screen.getAllByText("@fox").length).toBeGreaterThan(0);
  expect(screen.getAllByText(/exchanging/).length).toBeGreaterThan(0);
  expect(screen.getAllByText(/2 watching/).length).toBeGreaterThan(0);
  expect(screen.getByText(/Draw: 1\/2 completed/)).toBeTruthy();
  expect(screen.getByText(/Vote: @fox \(2\)/)).toBeTruthy();
  expect(screen.getByText(/The village won/)).toBeTruthy();
  expect(screen.getByText("Scores:")).toBeTruthy();
  expect(screen.getByText("Player 1: 3")).toBeTruthy();
  const panel = within(screen.getByRole("dialog", { name: "watch panel" }));
  const buttons = panel.getAllByRole("button");
  expect(buttons).toHaveLength(2); // Close panel and replay; no player controls.
  expect((panel.getByRole("button", { name: "Replay last update" }) as HTMLButtonElement).disabled).toBe(true);
  expect(panel.getByRole("button", { name: "Close panel" })).toBeTruthy();
  expect(panel.queryByRole("button", { name: "Draw" })).toBeNull();
  expect(panel.queryByRole("button", { name: "Vote" })).toBeNull();
});
