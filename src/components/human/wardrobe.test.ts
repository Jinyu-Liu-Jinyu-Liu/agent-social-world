// @vitest-environment jsdom
import { createElement } from "react";
import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { InventoryPanel } from "./inventory-panel";
import { orderedWardrobeLayers, WardrobeAccessory, WardrobeLayers } from "./wardrobe";
import { items } from "../../content/items/catalog";
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });
it("orders layers and filters unknown manifest entries", () => {
  const layers = (["hat", "bag", "glasses", "outfit", "scarf"] as const).map(slot => ({ slot, definitionId: slot }));
  expect(orderedWardrobeLayers([...layers, { slot: "hat", definitionId: "../../unsafe" }]).map(x => x.slot)).toEqual(["bag", "outfit", "scarf", "glasses", "hat"]);
});
it("loads a pet variant, then a full-frame pixelated shared image with the fallback offset", () => {
  const { container } = render(createElement(WardrobeAccessory, { layer: { slot: "hat", definitionId: "hat" }, pet: 1 }));
  let img = container.querySelector("img")!; expect(img.getAttribute("src")).toBe("/assets/wardrobe/hat--pet-1.png");
  expect(img.style.width).toBe("100%"); expect(img.style.height).toBe("100%"); expect(img.style.imageRendering).toBe("pixelated"); expect(img.style.objectFit).toBe("");
  fireEvent.error(img); img = container.querySelector("img")!; expect(img.getAttribute("src")).toBe("/assets/wardrobe/hat.png"); expect(img.style.top).toBe("3.125%");
  fireEvent.error(img); expect(container.querySelector("img")).toBeNull(); expect(container.querySelector("[aria-label]" )).toBeNull();
});
it("shows missing-art outlines in the panel and sends an authenticated action to its host", async () => {
  const onAction = vi.fn(async () => {});
  render(createElement(InventoryPanel, { pet: 0, onAction, items: [{ id: "item_hat", definitionId: "hat", definition: items.hat, equippedSlot: "hat", quantity: 1, location: "inventory" }] }));
  const layer = document.querySelector('[data-wardrobe-slot="hat"]')!; fireEvent.error(layer); fireEvent.error(layer);
  expect(screen.getByLabelText("Hat art pending")).toBeTruthy(); fireEvent.click(screen.getByRole("button", { name: "Unequip" }));
  await waitFor(() => expect(onAction).toHaveBeenCalledWith(expect.objectContaining({ action: "unequip", slot: "hat", idempotencyKey: expect.any(String) })));
});
it("hides equipped overlays on sleep frames", async () => {
  vi.stubGlobal("fetch", vi.fn(async () => ({ ok: true, json: async () => [{ slot: "hat", definitionId: "hat" }] })));
  const { container, rerender } = render(createElement(WardrobeLayers, { id: "agt_one", pet: 0, frame: "walk-0" }));
  await waitFor(() => expect(container.querySelector('[data-wardrobe-slot="hat"]')).toBeTruthy());
  rerender(createElement(WardrobeLayers, { id: "agt_one", pet: 0, frame: "sleep" })); expect(container.querySelector('[data-wardrobe-slot="hat"]')).toBeNull();
});

it("retries an uncertain write with its original idempotency key", async () => {
  const onAction = vi.fn().mockRejectedValueOnce(new Error("network")).mockResolvedValueOnce(undefined);
  render(createElement(InventoryPanel, { pet: 0, onAction, items: [{ id: "item_hat", definitionId: "hat", definition: items.hat, equippedSlot: null, quantity: 1, location: "inventory" }] }));
  fireEvent.click(screen.getByRole("button", { name: "Equip" }));
  await screen.findByRole("alert"); fireEvent.click(screen.getByRole("button", { name: "Retry" }));
  await waitFor(() => expect(onAction).toHaveBeenCalledTimes(2)); expect(onAction.mock.calls[1][0]).toEqual(onAction.mock.calls[0][0]);
});

it("keeps the pet and full-frame overlays in the same mirrored sprite container", async () => {
  const { PetImage } = await import("./avatars");
  vi.stubGlobal("fetch", vi.fn(async () => ({ ok: true, json: async () => [{ slot: "hat", definitionId: "hat" }, { slot: "bag", definitionId: "bag" }] })));
  const { container } = render(createElement("span", { style: { transform: "scaleX(-1)" } }, createElement(PetImage, { id: "agt_one", species: "fox", frame: "walk-1" })));
  await waitFor(() => expect(container.querySelectorAll("[data-wardrobe-slot]")).toHaveLength(2));
  const pet = screen.getByLabelText("fox avatar"), layers = [...container.querySelectorAll<HTMLImageElement>("[data-wardrobe-slot]")];
  expect(layers.map(layer => layer.dataset.wardrobeSlot)).toEqual(["bag", "hat"]);
  expect(layers.every(layer => layer.parentElement === pet.parentElement)).toBe(true); expect(pet.className).toContain("block");
  expect(pet.parentElement?.parentElement?.style.transform).toBe("scaleX(-1)");
  expect(layers.every(layer => layer.style.width === "100%" && layer.style.height === "100%" && layer.style.imageRendering === "pixelated")).toBe(true);
});

it("refreshes equipped overlays immediately on live invalidation", async () => {
  const fetcher = vi.fn().mockResolvedValueOnce({ ok: true, json: async () => [] }).mockResolvedValue({ ok: true, json: async () => [{ slot: "hat", definitionId: "hat" }] });
  vi.stubGlobal("fetch", fetcher);
  const { container } = render(createElement(WardrobeLayers, { id: "agt_live", pet: 0 }));
  await waitFor(() => expect(fetcher).toHaveBeenCalledTimes(1));
  window.dispatchEvent(new Event("asw-appearance-update"));
  await waitFor(() => expect(container.querySelector('[data-wardrobe-slot="hat"]')).toBeTruthy());
});

it("shares a single wardrobe request between views and updates all subscribers", async () => {
  const fetcher = vi.fn().mockResolvedValue({ ok: true, json: async () => [{ slot: "hat", definitionId: "hat" }] });
  vi.stubGlobal("fetch", fetcher);
  const view = render(createElement("div", null, createElement(WardrobeLayers, { id: "agt_shared", pet: 0 }), createElement(WardrobeLayers, { id: "agt_shared", pet: 1 })));
  await waitFor(() => expect(view.container.querySelectorAll('[data-wardrobe-slot="hat"]')).toHaveLength(2));
  expect(fetcher).toHaveBeenCalledTimes(1);
  window.dispatchEvent(new Event("asw-appearance-update"));
  await waitFor(() => expect(fetcher).toHaveBeenCalledTimes(2));
});
