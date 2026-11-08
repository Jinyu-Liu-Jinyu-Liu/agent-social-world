// @vitest-environment jsdom
import { createElement } from "react";
import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { HumanHome } from "../../contracts";
import { DressingPanel } from "./dressing-panel";

afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });
it("previews nine looks and owned accessories, then saves the chosen outfit atomically", async () => {
 const response = { agentId: "agt_a", name: "A", petLook: 1, promptPending: true, items: [{ id: "item_hat", definitionId: "hat", equippedSlot: null, definition: { name: "Hat", slot: "hat" } }, { id: "item_bag", definitionId: "bag", equippedSlot: "bag", definition: { name: "Bag", slot: "bag" } }] };
 const fetcher = vi.fn().mockResolvedValueOnce({ ok: true, json: async () => response }).mockResolvedValue({ ok: true, json: async () => ({ changed: true }) });
 vi.stubGlobal("fetch", fetcher);
 const onDone = vi.fn(); const agents = [{ agent: { id: "agt_a", status: "active", name: "A" } }] as HumanHome["agents"];
 const { container } = render(createElement(DressingPanel, { agents, onDone }));
 await screen.findByText("Choose a look for your agent"); expect(screen.getAllByRole("radio")).toHaveLength(9);
 fireEvent.click(screen.getByRole("radio", { name: "Persian cat" }));
 fireEvent.change(screen.getByLabelText("hat"), { target: { value: "item_hat" } });
 const layers = [...container.querySelectorAll<HTMLImageElement>("[data-wardrobe-slot]")];
 expect(layers.map(layer => layer.dataset.wardrobeSlot)).toEqual(["bag", "hat"]);
 expect(screen.getByAltText("A mirror preview").getAttribute("src")).toContain("pet-5-idle");
 expect(screen.getByRole("option", { name: "Bucket hat" })).toBeTruthy();
 fireEvent.click(screen.getByRole("button", { name: "Save look" }));
 await waitFor(() => expect(onDone).toHaveBeenCalledOnce());
 const request = fetcher.mock.calls[1][1];
 expect(JSON.parse(request.body)).toMatchObject({ agentId: "agt_a", dismissPrompt: true, change: { petLook: 5, slots: { hat: "item_hat", bag: "item_bag" } } });
 expect(request.headers["Idempotency-Key"]).toBeTruthy();
});
