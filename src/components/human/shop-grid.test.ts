// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { createElement } from "react";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import catalog from "../../content/shop/penny-grid.catalog.json";
import { ShopPanel } from "./shop";
vi.mock("./game-shell", () => ({ useGamePanels: () => ({ panel: "shop", open: vi.fn() }) }));
vi.mock("./language", () => ({ useLanguage: () => ({ t: (s: string) => s }) }));
beforeEach(() => { HTMLDialogElement.prototype.showModal = function () { this.open = true; }; HTMLDialogElement.prototype.close = function () { this.open = false; }; });
afterEach(() => { cleanup(); vi.restoreAllMocks(); });
it("filters without changing selection and retries an uncertain purchase with the same key", async () => {
 const calls: string[] = []; let purchases = 0;
 const data = { balance: 100, items: catalog.items.map(item => ({ id: item.definitionId, name: item.name, price: item.targetPrice })) };
 vi.stubGlobal("fetch", vi.fn(async (_url: string, init?: RequestInit) => {
  if (init?.method === "POST") { calls.push(String(init.body)); purchases++; if (purchases === 1) throw Error("Connection lost"); return new Response(JSON.stringify({ summary: "Purchased" }), { status: 200 }); }
  return new Response(JSON.stringify(data), { status: 200 });
 }));
 render(createElement(ShopPanel, { agentId: "agt_1" }));
 await screen.findByRole("button", { name: "Bucket hat ₳25" });
 fireEvent.click(screen.getByRole("button", { name: "Accessories" }));
 expect(screen.queryByRole("button", { name: "Bucket hat ₳25" })).toBeNull();
 expect(screen.getByRole("button", { name: "Buy for ₳25" })).toBeTruthy();
 fireEvent.click(screen.getByRole("button", { name: "Buy for ₳25" }));
 await screen.findByRole("button", { name: "Confirm" }); expect(purchases).toBe(0);
 fireEvent.click(screen.getByRole("button", { name: "Confirm" }));
 await screen.findByRole("button", { name: "Retry" }); fireEvent.click(screen.getByRole("button", { name: "Retry" }));
 await waitFor(() => expect(screen.getByRole("status").textContent).toContain("purchased"));
 expect(calls).toHaveLength(2); expect(calls[0]).toBe(calls[1]); expect(JSON.parse(calls[0]).input.definitionId).toBe("hat");
});
