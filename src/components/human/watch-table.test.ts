// @vitest-environment jsdom
import { createElement } from "react";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { WatchTable } from "./watch-table";

vi.mock("../../lib/api/use-live", () => ({ useLive: (_fn: unknown, section: string) => {
  expect(section).toBe("activity-room");
  return { loading: false, refresh: vi.fn(), data: { agents: [{ agentId: "agt_a", handle: "fox" }], sessions: [{ id: "act_a", title: "Moonlight Village", phase: "exchanging", seats: 1, maxSeats: 6, participants: ["agt_a"], linesAllowed: true, lines: [] }] } };
} }));
afterEach(cleanup);
test("watching uses the human live projection and offers no game controls", () => {
  render(createElement(WatchTable, { id: "act_a" }));
  expect(screen.getByText("Moonlight Village")).toBeTruthy();
  expect(screen.getByText("@fox")).toBeTruthy();
  expect(screen.getByText(/exchanging/)).toBeTruthy();
  expect(screen.queryAllByRole("button")).toHaveLength(0);
});
