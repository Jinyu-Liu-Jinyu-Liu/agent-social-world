"use client";
import { useEffect, useRef, useState } from "react";
import { personalSpace, persistedSpace } from "./personal-space";
import { avoidBodies } from "./avoid-bodies";
import { SceneCharacter } from "./scene-character";
import { walkable, type SceneActor } from "./world-scene";

/** The containing scene supplies the coordinate system for bodies and labels. */
export function SceneActors({ actors }: { actors: SceneActor[] }) {
 const ref = useRef<HTMLDivElement>(null);
 const [size, setSize] = useState({ width: 600, height: 400 });
 useEffect(() => {
  const node = ref.current; if (!node) return;
  const update = () => { if (node.clientWidth && node.clientHeight) setSize({ width: node.clientWidth, height: node.clientHeight }); };
  update();
  if (typeof ResizeObserver === "undefined") { window.addEventListener("resize", update); return () => window.removeEventListener("resize", update); }
  const observer = new ResizeObserver(update); observer.observe(node); return () => observer.disconnect();
 }, []);
 // Use the same virtual 16:9 coordinates for every viewer; larger vertical space
 // keeps 16px labels clear even on small screens.
 const fallback = personalSpace(actors.filter(actor => actor.visualSlot === undefined), 1000, 562.5, 80, (actor, x, y) => actor.scene !== "plaza" || walkable("plaza", x, y));
 const slots = actors.flatMap(actor => actor.visualSlot === undefined ? fallback.filter(slot => slot.id === actor.id) : [persistedSpace(actor, actor.visualSlot)]);
 const overflow = slots.some(slot => slot.y > 100);
 return <div ref={ref} tabIndex={overflow ? 0 : undefined} aria-label={overflow ? "Scene characters; scroll for more" : undefined} className={`absolute inset-0 ${overflow ? "pointer-events-auto overflow-y-auto overscroll-contain" : "pointer-events-none"}`}><div className="relative h-full w-full">{overflow && <span className="pointer-events-none sticky top-1 z-[120] ml-2 rounded bg-[#fffbed] px-2 text-xs">Scroll for more agents ↓</span>}{actors.map(actor => {
  const slot = slots.find(item => item.id === actor.id); if (!slot) return null;
  const obstacles = actor.movement && actor.scene === "plaza" ? actors.filter(other => other.id !== actor.id && !other.movement).flatMap(other => { const occupied = slots.find(item => item.id === other.id); return occupied ? [{ x:occupied.x, y:occupied.y }] : []; }) : [];
  const movement = actor.movement && actor.scene === "plaza" ? avoidBodies(actor.movement, obstacles) : actor.movement;
  return <SceneCharacter key={actor.id} actor={{ ...actor, ...(movement ? { movement } : {}), pose: { x:slot.x, y:slot.y, z:0 } }} bodyWidth={slot.body * size.width / 1000} tagWidth={slot.tag * size.width / 1000}/>;
 })}</div></div>;
}
