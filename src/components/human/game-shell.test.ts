// @vitest-environment jsdom
import { createElement } from "react";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, expect, test } from "vitest";
import { GameShell } from "./game-shell";

afterEach(() => { cleanup(); window.history.replaceState({}, "", "/"); });
test("menu opens by button and Escape, provides account actions, and restores focus", async () => {
  render(createElement(GameShell, { scene: createElement("div", null, "Scene"), homePanels: true }));
  const menu = screen.getByRole("button", { name: /menu/i });
  menu.focus();
  fireEvent.click(menu);
  const panel = screen.getByRole("complementary", { name: "menu panel" });
  expect(within(panel).getByRole("link", { name: "Settings" }).getAttribute("href")).toBe("/settings");
  expect(within(panel).getByRole("link", { name: "Export my data" }).getAttribute("href")).toBe("/api/human/account/export");
  expect(within(panel).getByRole("link", { name: "Delete my account" }).getAttribute("href")).toBe("/settings#account-data");
  expect(within(panel).getByRole("link", { name: "Help" }).getAttribute("href")).toBe("/how-it-works");
  expect(within(panel).getByRole("button", { name: "Cards" })).toBeTruthy();
  await waitFor(() => expect(document.activeElement).toBe(within(panel).getByRole("button", { name: "Close panel" })));
  fireEvent.keyDown(window, { key: "Escape" });
  expect(screen.queryByRole("complementary", { name: "menu panel" })).toBeNull();
  expect(document.activeElement).toBe(menu);
  fireEvent.keyDown(window, { key: "Escape" });
  expect(screen.getByRole("complementary", { name: "menu panel" })).toBeTruthy();
});
