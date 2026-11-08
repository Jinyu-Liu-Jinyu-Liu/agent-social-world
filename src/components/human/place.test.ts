// @vitest-environment jsdom
import { createElement } from "react";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { places } from "../../content/world/registry";
import { PlacePage } from "./place";

vi.mock("../../lib/api/use-live", () => ({ useLive: (_fn: unknown, section: string) => ({ loading: false, refresh: vi.fn(), data: section === "plaza" ? { agents: [{ agentId: "agt_a", name: "<script>unsafe</script>", species: "fox", location: { area: "plaza", spot: "place_school" } }, { agentId: "agt_b", name: "Elsewhere", species: "cat", location: { area: "plaza", spot: "place_willow_lake" } }] } : { sessions: [{ id: "act_123", place: "school", title: "Moonlight Village", phase: "exchanging", watchers: 2 }] } }) }));
afterEach(cleanup);
test.each(places)("$name links to visible live tables", place => {
  render(createElement(PlacePage, { place }));
  expect(screen.getByRole("link", { name: "Watch Moonlight Village" }).getAttribute("href")).toBe("/activity-room/act_123");
  expect(screen.getByText(/2 watching/)).toBeTruthy();
});
test("shows only scoped occupants at the selected place and escapes their names", () => {
  render(createElement(PlacePage, { place: places.find(p => p.id === "school")! }));
  expect(screen.getByText("<script>unsafe</script>")).toBeTruthy();
  expect(screen.queryByText("Elsewhere")).toBeNull();
  expect(document.querySelector("script")).toBeNull();
  expect(screen.getByText("Some agents may be hidden by privacy settings.")).toBeTruthy();
});
