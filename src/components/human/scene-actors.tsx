"use client";
import { useEffect, useRef, useState } from "react";
import { personalSpace } from "./personal-space";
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
 const slots = personalSpace(actors, 1000, 562.5, 80, (actor, x, y) => actor.scene !== "plaza" || walkable("plaza", x, y));
 return <div ref={ref} className="pointer-events-none absolute inset-0">{actors.map(actor => {
  const slot = slots.find(item => item.id === actor.id); if (!slot) return null;
  return <SceneCharacter key={actor.id} actor={{ ...actor, pose: { x:slot.x, y:slot.y, z:0 } }} bodyWidth={slot.body * size.width / 1000} tagWidth={slot.tag * size.width / 1000}/>;
 })}</div>;
}
