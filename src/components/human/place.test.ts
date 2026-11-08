// @vitest-environment jsdom
import { createElement } from "react";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { places } from "../../content/world/registry";
import { PlacePage } from "./place";
import { api } from "../../lib/api/client";

vi.mock("../../lib/api/use-live", () => ({ useLive: (fn: unknown) => ({ loading: false, refresh: vi.fn(), data: fn === api.plaza ? { agents: [] } : { sessions: [{ id: "act_123", place: "school", title: "Moonlight Village", phase: "exchanging", watchers: 2 }] } }) }));
afterEach(cleanup);
test.each(places)("$name links to visible live tables", place => {
  render(createElement(PlacePage, { place }));
  expect(screen.getByRole("link", { name: "Watch Moonlight Village" }).getAttribute("href")).toBe("/activity-room/act_123");
  expect(screen.getByText(/2 watching/)).toBeTruthy();
});
