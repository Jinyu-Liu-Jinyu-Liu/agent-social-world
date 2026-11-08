"use client";
import { useEffect, useState } from "react";
import { WardrobeSlotSchema, type WardrobeSlot } from "../../contracts/inventory";
import { items, wardrobeLayerOrder, wardrobeLookOffsets } from "../../content/items/catalog";

export type WardrobeLayer = { slot: WardrobeSlot; definitionId: string };
export function wardrobeOffset(pet: number) { return wardrobeLookOffsets[pet] ?? wardrobeLookOffsets[0]; }
export function orderedWardrobeLayers(layers: readonly WardrobeLayer[]) {
  return [...layers].filter(layer => items[layer.definitionId]?.slot === layer.slot).sort((a, b) => wardrobeLayerOrder.indexOf(a.slot) - wardrobeLayerOrder.indexOf(b.slot));
}
/** Missing variants fall back to shared art; missing shared art is invisible in world scenes. */
export function WardrobeAccessory({ layer, pet, preview = false }: { layer: WardrobeLayer; pet: number; preview?: boolean }) {
  const [asset, setAsset] = useState<"variant" | "shared" | "missing">("variant");
  const look = Number.isInteger(pet) && pet >= 0 && pet < wardrobeLookOffsets.length ? pet : 0;
  const offset = asset === "shared" ? wardrobeOffset(look) : { x: 0, y: 0 };
  if (items[layer.definitionId]?.slot !== layer.slot) return null;
  // These beret looks have no reviewed variant; do not use the shared fallback.
  if (layer.definitionId === "beret" && look >= 2 && look <= 5) return null;
  if (asset === "missing") return preview ? <span aria-label={`${items[layer.definitionId]?.name ?? layer.slot} art pending`} className="absolute inset-0 border border-current"/> : null;
  const suffix = asset === "variant" ? `--pet-${look}` : "";
  return <img alt="" aria-hidden="true" data-wardrobe-slot={layer.slot} data-wardrobe-asset={asset} src={`/assets/wardrobe/${layer.definitionId}${suffix}.png`} onError={() => setAsset(asset === "variant" ? "shared" : "missing")} style={{ position: "absolute", left: `${offset.x / 128 * 100}%`, top: `${offset.y / 96 * 100}%`, width: "100%", height: "100%", imageRendering: "pixelated", pointerEvents: "none" }}/>;
}
type WardrobeSubscription = { listeners: Set<(layers: WardrobeLayer[]) => void>; layers: WardrobeLayer[]; pending: boolean; dirty: boolean; timer: ReturnType<typeof setInterval>; update: () => void };
const subscriptions = new Map<string, WardrobeSubscription>();
function subscribeWardrobe(id: string, listener: (layers: WardrobeLayer[]) => void) {
  let entry = subscriptions.get(id);
  if (!entry) {
    const state: WardrobeSubscription = { listeners: new Set(), layers: [], pending: false, dirty: false, timer: undefined as unknown as ReturnType<typeof setInterval>, update: () => {} };
    state.update = () => {
      if (state.pending) { state.dirty = true; return; }
      state.pending = true;
      void fetch(`/api/world/wardrobe?agentId=${encodeURIComponent(id)}`).then(r => r.ok ? r.json() : []).then((value: unknown) => {
        if (!Array.isArray(value)) return;
        state.layers = orderedWardrobeLayers(value.filter((v): v is WardrobeLayer => !!v && typeof v === "object" && WardrobeSlotSchema.safeParse(v.slot).success && typeof v.definitionId === "string"));
        for (const notify of state.listeners) notify(state.layers);
      }).catch(() => { /* Keep the last known appearance on a transient failure. */ }).finally(() => {
        state.pending = false;
        if (state.dirty && state.listeners.size) { state.dirty = false; state.update(); }
      });
    };
    state.timer = setInterval(state.update, 15000);
    window.addEventListener("asw-appearance-update", state.update);
    subscriptions.set(id, state); entry = state;
    state.listeners.add(listener); state.update();
  } else { entry.listeners.add(listener); listener(entry.layers); }
  const active = entry;
  return () => {
    active.listeners.delete(listener);
    if (!active.listeners.size) { clearInterval(active.timer); window.removeEventListener("asw-appearance-update", active.update); subscriptions.delete(id); }
  };
}
export function WardrobeLayers({ id, pet, frame = "idle" }: { id?: string; pet: number; frame?: string }) {
  const [layers, setLayers] = useState<WardrobeLayer[]>([]);
  useEffect(() => {
    if (!id) return;
    return subscribeWardrobe(id, setLayers);
  }, [id]);
  // Sleep sprites curl differently from the upright reference; hide all slots until sleep art exists.
  if (frame.startsWith("sleep")) return null;
  return <>{orderedWardrobeLayers(layers).map(layer => <WardrobeAccessory key={`${pet}:${layer.slot}:${layer.definitionId}`} layer={layer} pet={pet}/>)}</>;
}
