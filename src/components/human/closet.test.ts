// @vitest-environment jsdom
import { createElement } from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { HumanHomeSchema } from "../../contracts";
import examples from "../../contracts/fixtures/examples.json";
import { Closet } from "./closet";
vi.mock("./game-shell", () => ({ useGamePanels: () => ({ panel: "closet", open: vi.fn() }) }));
vi.mock("./language", () => ({ useLanguage: () => ({ t: (s: string) => s }) }));
vi.mock("./place-scene", () => ({ useNight: () => 0 }));
beforeEach(() => { HTMLDialogElement.prototype.showModal = function () { this.open = true; }; HTMLDialogElement.prototype.close = function () { this.open = false; }; });
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });
it("aggregates owned definitions and keeps unknown items accessible without mutations", async () => {
 const fetcher = vi.fn(async (_url: string, _init?: RequestInit) => new Response(JSON.stringify({ agentId: "agt_1", items: [
  { id: "one", definitionId: "paper-lantern", quantity: 2, location: "inventory", equippedSlot: null },
  { id: "two", definitionId: "paper-lantern", quantity: 1, location: "living_room", equippedSlot: null },
  { id: "three", definitionId: "unknown-item", quantity: 1, location: "chest", equippedSlot: null },
 ] }), { status: 200 })); vi.stubGlobal("fetch", fetcher);
 render(createElement(Closet, { agentId: "agt_1", home: HumanHomeSchema.parse(examples.HumanHomeSchema) }));
 fireEvent.click(await screen.findByRole("button", { name: "Festival lantern ×3" }));
 expect(screen.getByText("Festival lantern", { selector: "strong" }).parentElement?.textContent).toContain("×3 · Not equipped");
 fireEvent.click(screen.getByRole("button", { name: "unknown-item ×1" }));
 expect(screen.getByText("unknown-item", { selector: "strong" }).parentElement?.textContent).toContain("×1 · Not equipped");
 expect(fetcher).toHaveBeenCalledTimes(1); expect(fetcher.mock.calls[0][1]?.method).toBeUndefined();
});
it("ignores a stale response when the active agent changes", async () => {
 let resolveOld!: (value: Response) => void;
 vi.stubGlobal("fetch", vi.fn((url: string) => url.includes("agt_old") ? new Promise<Response>(resolve => { resolveOld = resolve; }) : Promise.resolve(new Response(JSON.stringify({ agentId: "agt_new", items: [] }), { status: 200 }))));
 const home = HumanHomeSchema.parse(examples.HumanHomeSchema);
 const view = render(createElement(Closet, { agentId: "agt_old", home }));
 await screen.findByText("Loading wardrobe…"); await new Promise(resolve => setTimeout(resolve, 10));
 view.rerender(createElement(Closet, { agentId: "agt_new", home }));
 await screen.findByText("Your wardrobe is empty.");
 resolveOld(new Response(JSON.stringify({ agentId: "agt_old", items: [{ id: "x", definitionId: "hat", quantity: 1, location: "inventory", equippedSlot: null }] }), { status: 200 }));
 await new Promise(resolve => setTimeout(resolve, 10)); expect(screen.queryByRole("button", { name: /Bucket hat/ })).toBeNull();
});
