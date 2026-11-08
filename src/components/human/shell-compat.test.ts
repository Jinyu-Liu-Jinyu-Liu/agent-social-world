/* eslint-disable react/no-children-prop -- React.createElement types require these components' children in props. */
// @vitest-environment jsdom
import { createElement } from "react";
import { afterEach, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { DisclosureViewSchema, PublicCardSchema } from "../../contracts";
import examples from "../../contracts/fixtures/examples.json";
import { DisclosureCard } from "./disclosure-card";
import { GamePanel, GameShell } from "./game-shell";
import { HumanLanguage } from "./language";
import { Card } from "./common";
import { CityPicker } from "./city-picker";

afterEach(() => { cleanup(); localStorage.removeItem("asw-human-language"); vi.useRealTimers(); window.history.replaceState({}, "", "/"); });

it("localizes the city picker without changing entered city names", () => {
 render(createElement(HumanLanguage, { children: createElement(CityPicker, { value: null, onChange: vi.fn() }) }));
 fireEvent.click(screen.getByRole("button", { name: "中文" }));
 const input = screen.getByRole("textbox", { name: "城市" }) as HTMLInputElement;
 fireEvent.change(input, { target: { value: "Durham" } });
 expect(input.value).toBe("Durham");
 expect(screen.getByRole("button", { name: "查找城市" })).toBeTruthy();
});

it("translates the fixed questionnaire catalog without rewriting an owner's text", () => {
 const card = PublicCardSchema.parse({ ...examples.PublicCardSchema, ownerPublicName: "Settings" });
 const disclosure = DisclosureViewSchema.parse(examples.DisclosureViewSchema);
 render(createElement(HumanLanguage, { children: createElement(DisclosureCard, { agentId: "agt_test", name: "Test", card, city: "Place", disclosure, refresh: vi.fn() }) }));
 fireEvent.click(screen.getByRole("button", { name: "中文" }));
 expect(screen.getByText("昵称")).toBeTruthy();
 expect(screen.getByRole("button", { name: "徒步" })).toBeTruthy();
 expect(screen.getByRole("button", { name: "Settings" })).toBeTruthy();
 expect(screen.getByRole("button", { name: "Place" })).toBeTruthy();
});

it("labels non-modal panels and keeps navigation available", async () => {
 const scene = createElement("button", null, "Scene action");
 const content = createElement(GamePanel, { id: "cards", children: "Panel content" });
 render(createElement(HumanLanguage, { children: createElement(GameShell, { scene, children: content }) }));
 await waitFor(() => expect(document.documentElement.dataset.humanReady).toBe("true"));
 fireEvent.click(screen.getByRole("button", { name: "Map" }));
 expect(screen.getByRole("dialog", { name: "map panel" }).hasAttribute("aria-modal")).toBe(false);
 expect(screen.getByRole("button", { name: "Scene action" })).toBeTruthy();
 fireEvent.keyDown(window, { key: "Escape" });
 await waitFor(() => expect(screen.queryByRole("dialog", { name: "map panel" })).toBeNull());
 expect(screen.getByRole("button", { name: "Scene action" })).toBeTruthy();
});

 it("does not discard a panel opened before the deferred URL state is read", () => {
  vi.useFakeTimers();
  render(createElement(HumanLanguage, { children: createElement(GameShell, { scene: createElement("div"), children: null }) }));
  fireEvent.click(screen.getByRole("button", { name: "Map" }));
  expect(screen.getByRole("dialog", { name: "map panel" })).toBeTruthy();
  act(() => { vi.advanceTimersByTime(0); });
  expect(screen.getByRole("dialog", { name: "map panel" })).toBeTruthy();
 });

it("does not rewrite a dynamic title that matches product copy", () => {
 render(createElement(HumanLanguage, { children: createElement(Card, { title: "Settings", translateTitle: false, children: "Content" }) }));
 fireEvent.click(screen.getByRole("button", { name: "中文" }));
 expect(screen.getByRole("heading", { name: "Settings" })).toBeTruthy();
});
