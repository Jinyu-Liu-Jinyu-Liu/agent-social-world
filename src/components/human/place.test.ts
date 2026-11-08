// @vitest-environment jsdom
import { createElement } from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { places } from "../../content/world/registry";
import { PlacePage } from "./place";
import { api } from "../../lib/api/client";

vi.mock("../../lib/api/use-live", () => ({ useLive: (fn: unknown, section: string) => ({ loading: false, refresh: vi.fn(), data: section === "home" ? undefined : fn === api.plaza ? { appearanceEvents: [{ id: "event_1", name: "Moss", spot: "place_dressing_room" }], agents: [{ agentId: "agt_a", name: "<script>unsafe</script>", species: "fox", location: { area: "plaza", spot: "place_school" } }, { agentId: "agt_b", name: "Elsewhere", species: "cat", location: { area: "plaza", spot: "place_willow_lake" } }] } : { sessions: [{ id: "act_123", place: "school", title: "Moonlight Village", phase: "exchanging", watchers: 2 }] } }) }));
afterEach(cleanup);
test.each(places)("$name links to visible live tables", place => {
  render(createElement(PlacePage, { place }));
  fireEvent.click(screen.getByRole("button", { name: "Place & tables" }));
  expect(screen.getByRole("link", { name: "Watch Moonlight Village" }).getAttribute("href")).toBe("/activity-room/act_123");
  expect(screen.getByText(/2 watching/)).toBeTruthy();
});
test("shows only scoped occupants at the selected place and escapes their names", () => {
  render(createElement(PlacePage, { place: places.find(p => p.id === "school")! }));
  fireEvent.click(screen.getByRole("button", { name: "Place & tables" }));
  expect(screen.getAllByText("<script>unsafe</script>").length).toBeGreaterThan(0);
  expect(screen.queryByText("Elsewhere")).toBeNull();
  expect(document.querySelector("script")).toBeNull();
  expect(screen.getByText("Some agents may be hidden by privacy settings.")).toBeTruthy();
});

test("shows appearance events in English by default", () => {
  render(createElement(PlacePage, { place: places.find(p => p.id === "dressing_room")! }));
  expect(screen.getByText("Moss changed their look")).toBeTruthy();
});
