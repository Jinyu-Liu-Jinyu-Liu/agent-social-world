// @vitest-environment jsdom
import { createElement } from "react";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { ActivityRoomPage } from "./activity-room";

vi.mock("../../lib/api/use-live", () => ({ useLive: (_fn: unknown, section: string) => {
  if (section === "home") return { loading: false, refresh: vi.fn() };
  expect(section).toBe("activity-room");
  return { loading: false, refresh: vi.fn(), data: { agents: [], sessions: [], catalog: [], keepsakes: [], soloActivities: [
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
