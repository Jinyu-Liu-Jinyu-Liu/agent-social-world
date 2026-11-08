"use client";
import { personalSpace, persistedSpace, plazaCellCandidates, plazaCellSpace } from "./personal-space";
import { avoidBodies } from "./avoid-bodies";
import { SceneCharacter } from "./scene-character";
import { KitIcon } from "./ui-kit";
import { type SceneActor } from "./world-scene";

/** Place art reserves its bottom 10% as a shared walkable foreground. */
export function placeFloorSlots(actors: SceneActor[]) {
 const ordered = [...actors].sort((a, b) => a.id.localeCompare(b.id));
 const used = new Set(ordered.flatMap(actor => actor.visualSlot === undefined ? [] : [actor.visualSlot]));
 const floorSlots = ordered.map(actor => { if (actor.visualSlot !== undefined) return actor.visualSlot; let slot = 0; while (used.has(slot)) slot++; used.add(slot); return slot; });
 const maxRow = Math.max(0, ...floorSlots.map(slot => Math.floor(slot / 8)));
 const rowGap = maxRow ? 10 / maxRow : 10;
 const body = Math.min(72, Math.max(1, rowGap * 562.5 / 100 * 0.6));
 return ordered.map((actor, index) => { const slot = floorSlots[index], row = Math.floor(slot / 8); return { id: actor.id, x: 6.25 + slot % 8 * 12.5, y: 86 + row * rowGap, body, tag: 116, cellWidth: 125, cellHeight: rowGap * 562.5 / 100 }; });
}

/** The containing scene supplies the coordinate system for bodies and labels. */
export function SceneActors({ actors, placeFloor = false }: { actors: SceneActor[]; placeFloor?: boolean }) {
 // Use the same virtual 16:9 coordinates for every viewer; larger vertical space
 // keeps 16px labels clear even on small screens.
 const fallback = personalSpace(actors.filter(actor => actor.scene !== "plaza" && actor.visualSlot === undefined), 1000, 562.5, 80);
 const used = new Set(actors.flatMap(actor => actor.scene === "plaza" && actor.worldCell !== undefined ? [actor.worldCell] : []));
 const plazaFallback = new Map<string, number>();
 for (const actor of actors.filter(item => item.scene === "plaza" && item.worldCell === undefined).sort((a,b)=>a.id < b.id ? -1 : a.id > b.id ? 1 : 0)) {
  let cell = plazaCellCandidates(actor.pose).find(candidate => !used.has(candidate));
  if (cell === undefined) { cell=32; while (used.has(cell)) cell++; }
  used.add(cell); plazaFallback.set(actor.id,cell);
 }
 const slots = placeFloor ? placeFloorSlots(actors) : actors.flatMap(actor => actor.scene === "plaza" ? [plazaCellSpace(actor.id, actor.worldCell ?? plazaFallback.get(actor.id)!)] : actor.visualSlot === undefined ? fallback.filter(slot => slot.id === actor.id) : [persistedSpace(actor, actor.visualSlot)]);
 const overflow = slots.some(slot => slot.y > 100);
 return <div tabIndex={overflow ? 0 : undefined} aria-label={overflow ? "Scene characters; scroll for more" : undefined} className={`absolute inset-0 ${overflow ? "pointer-events-auto overflow-y-auto overscroll-contain" : "pointer-events-none"}`}><div className="relative h-full w-full">{overflow && <span className="pointer-events-none sticky top-1 z-[120] ml-2 rounded bg-[#fffbed] px-2 text-xs">Scroll for more agents <KitIcon name="mini-arrow-down" alt="↓"/></span>}{actors.map(actor => {
  const slot = slots.find(item => item.id === actor.id); if (!slot) return null;
  const obstacles = actor.movement && actor.scene === "plaza" ? actors.filter(other => other.id !== actor.id && !other.movement).flatMap(other => { const occupied = slots.find(item => item.id === other.id); return occupied ? [{ x:occupied.x, y:occupied.y }] : []; }) : [];
  const movement = actor.movement && actor.scene === "plaza" ? avoidBodies(actor.movement, obstacles) : actor.movement;
  return <SceneCharacter key={actor.id} actor={{ ...actor, ...(movement ? { movement } : {}), ...(placeFloor ? { startAtPose: true } : {}), pose: { x:slot.x, y:slot.y, z:0 } }} bodyWidth={`${slot.body / 10}%`} tagWidth={`${slot.tag / slot.body * 100}%`}/>;
 })}</div></div>;
}
