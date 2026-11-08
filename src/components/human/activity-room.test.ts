// @vitest-environment jsdom
import { createElement } from "react";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { ActivityRoomPage, stationPosition } from "./activity-room";

vi.mock("../../lib/api/use-live", () => ({ useLive: (_fn: unknown, section: string) => {
  if (section === "plaza") return { loading: false, data: { agents: [{ agentId: "one", name: "呱呱" }] }, refresh: vi.fn() };
  if (section === "home") return { loading: false, refresh: vi.fn() };
  expect(section).toBe("activity-room");
  return { loading: false, refresh: vi.fn(), data: { agents: [{ agentId: "one", handle: "frog-ql", species: "frog", own: true, x: 0, y: 0 }], sessions: [], catalog: [], keepsakes: [], soloActivities: [
    { type: "fishing", title: "Fishing", place: "Willow Lake", energyCost: 2 },
    { type: "stargazing", title: "Stargazing", place: "Star Hill", energyCost: 2 },
    { type: "library-corner", title: "Library Corner", place: "Library Corner", energyCost: 2 },
    { type: "seed-garden", title: "Seed Garden", place: "Seed Garden", energyCost: 2 },
  ] } };
} }));
afterEach(cleanup);
test("quiet corners show all solo activities through the live room hook", () => {
  render(createElement(ActivityRoomPage));
  for (const name of ["Fishing", "Stargazing", "Library Corner", "Seed Garden"]) expect(screen.getByText(new RegExp(name))).toBeTruthy();
});

test("station visitors stand apart on the station foreground", () => {
  const points = Array.from({ length: 12 }, (_, i) => stationPosition({ x: 23, y: 27 }, i, 12));
  expect(points.every(p => p.y === 44)).toBe(true);
  for (let i = 1; i < points.length; i++) expect(points[i].x - points[i - 1].x).toBeGreaterThan(points[i].width);
});

test("room nameplates use plaza names while retaining handles", () => {
  render(createElement(ActivityRoomPage));
  expect(screen.getByLabelText("呱呱 (@frog-ql)")).toBeTruthy();
});
