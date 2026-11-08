"use client";
import { useEffect, useState } from "react";
import { WardrobeSlotSchema, type WardrobeSlot } from "../../contracts/inventory";

type Layer = { slot: WardrobeSlot; definitionId: string };
// Coordinates are percentages of the sprite box. These preliminary anchors are
// grouped by the nine Penny sprite silhouettes and can be tuned with the art.
const offsets = [[0, 0], [0, 3], [0, 0], [0, 0], [0, 0], [0, 0], [0, 4], [0, 4], [0, 4]] as const;
const anchors: Record<WardrobeSlot, { x: number; y: number; w: number; h: number }> = {
  hat: { x: 30, y: 7, w: 40, h: 22 }, glasses: { x: 30, y: 32, w: 40, h: 14 }, scarf: { x: 27, y: 53, w: 46, h: 16 },
  bag: { x: 65, y: 55, w: 22, h: 29 }, outfit: { x: 23, y: 51, w: 54, h: 38 },
};
export function wardrobeAnchor(pet: number, slot: WardrobeSlot) { const [dx, dy] = offsets[pet] ?? offsets[0]; const anchor = anchors[slot]; return { ...anchor, x: anchor.x + dx, y: anchor.y + dy }; }
function Accessory({ layer, pet }: { layer: Layer; pet: number }) {
  const [missing, setMissing] = useState(false); const a = wardrobeAnchor(pet, layer.slot);
  const style = { position: "absolute" as const, left: `${a.x}%`, top: `${a.y}%`, width: `${a.w}%`, height: `${a.h}%`, pointerEvents: "none" as const };
  return <span style={style} aria-label={`Equipped ${layer.slot}`}>{missing ? <span style={{ display: "block", width: "100%", height: "100%", border: "1px solid currentColor", borderRadius: "35%" }}/> : <img alt="" src={`/assets/wardrobe/${layer.definitionId}.png`} style={{ width: "100%", height: "100%", objectFit: "contain" }} onError={() => setMissing(true)}/>}</span>;
}
export function WardrobeLayers({ id, pet }: { id?: string; pet: number }) {
  const [layers, setLayers] = useState<Layer[]>([]);
  useEffect(() => {
    if (!id) return;
    let live = true;
    const update = () => { void fetch(`/api/world/wardrobe?agentId=${encodeURIComponent(id)}`).then(r => r.ok ? r.json() : []).then((value: unknown) => { if (!live || !Array.isArray(value)) return; setLayers(value.filter((v): v is Layer => !!v && typeof v === "object" && WardrobeSlotSchema.safeParse(v.slot).success && typeof v.definitionId === "string" && /^[a-z-]+$/.test(v.definitionId))); }).catch(() => { if (live) setLayers([]); }); };
    update(); const timer = setInterval(update, 15000); return () => { live = false; clearInterval(timer); };
  }, [id]);
  return <>{layers.map(layer => <Accessory key={`${layer.slot}:${layer.definitionId}`} layer={layer} pet={pet}/>)}</>;
}
