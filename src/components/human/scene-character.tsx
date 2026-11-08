"use client";
import { useEffect, useRef, useState } from "react";
import { useGameAudio } from "@/components/ui/audio/provider";
import { Avatar } from "./avatars";
import { motionFrames, PENNY_ART, spriteSkin, type MotionFrame, type Pose, type SceneActor } from "./world-scene";

export function SceneCharacter({ actor, label, visible = true }: { actor: SceneActor; label?: string; visible?: boolean }) {
 const { play } = useGameAudio();
 const ref = useRef<HTMLDivElement>(null);
 const current = useRef<MotionFrame>({ x: 9, y: 90, z: 0, phase: "idle" });
 const previousScene = useRef(actor.scene);
 const [frame, setFrame] = useState<MotionFrame>({ x: 9, y: 90, z: 0, phase: "idle" });
 const [facing, setFacing] = useState(1);
 const [reduced, setReduced] = useState(false);
 const { x, y, z, support } = actor.pose;
 useEffect(() => { if (frame.phase !== "walk" || !visible || reduced) return; play("footstep"); const timer = window.setInterval(() => play("footstep"), 450); return () => window.clearInterval(timer); }, [frame.phase, visible, reduced, play]);
 useEffect(() => {
  const media = window.matchMedia?.("(prefers-reduced-motion: reduce)");
  if (!media) return;
  const update = () => setReduced(media.matches); update(); media.addEventListener("change", update); return () => media.removeEventListener("change", update);
 }, []);
 useEffect(() => {
  const changedScene = previousScene.current !== actor.scene; previousScene.current = actor.scene;
  const from: Pose = changedScene ? { x: 9, y: 90, z: 0 } : current.current;
  const target = { x, y, z, support };
  if (!changedScene && from.x === x && from.y === y && from.z === z && from.support === support) return;
  const frames = motionFrames(from, target, actor.scene, actor.species, reduced);
  let handle: number, start: number | undefined;
  const draw = (time: number) => {
   start ??= time;
   // 25ms per frame follows the preview's short support transitions; reduced mode lands immediately.
   const index = reduced ? frames.length - 1 : Math.min(frames.length - 1, Math.floor((time - start) / 25));
   const next = frames[index];
   if (next.phase === "idle" && next.support) setFacing(next.support === "right" ? -1 : 1);
   else if (next.x !== current.current.x) setFacing(next.x < current.current.x ? -1 : 1);
   current.current = next; setFrame(next);
   if (index < frames.length - 1) handle = requestAnimationFrame(draw);
  };
  handle = requestAnimationFrame(draw); return () => cancelAnimationFrame(handle);
 }, [x, y, z, support, actor.scene, actor.species, reduced]);
// Sprite widths are app.js actorWidth() times 1.6; the PNG contact anchor is physics.js y=91/96.
 const skin = spriteSkin(actor.species, actor.id);
 const motion = frame.phase === "walk" ? `walk-${Math.floor((frame.x + frame.y) * 2) % 4}` : frame.phase === "board" ? skin !== null && skin >= 6 ? "fly-1" : "board-2" : "idle";
 return <div ref={ref} data-agent-id={actor.id} data-scene={actor.scene} data-support={frame.support ?? ""} data-motion={frame.phase} data-reduced-motion={reduced} role="img" aria-label={label ?? actor.name} className="pointer-events-none absolute" style={{ width: actor.scene === "kitchen" ? "25.6%" : actor.scene === "bathroom" ? "17.6%" : "16.8%", left: `${frame.x}%`, top: `${frame.y - frame.z}%`, transform: "translate(-50%, -94.79%)", zIndex: Math.round(frame.y), filter: "drop-shadow(1px 3px 1px #332a3330)" }}>
  <span className="block" style={{transform:`scaleX(${facing})`}}>{skin === null ? <Avatar species={actor.species} className="mx-auto h-auto w-2/3"/> : <img src={`${PENNY_ART}animation/pet-${skin}-${motion}.png`} alt={`${actor.species} avatar`} aria-label={`${actor.species} avatar`} className="block w-full [image-rendering:pixelated]"/>}</span>
  <span className="absolute bottom-full left-1/2 mb-0.5 w-max max-w-24 -translate-x-1/2 truncate rounded bg-[#fffbedee] px-1 text-center text-[10px] font-semibold text-[#574e3d]">{actor.name}</span>
  {(actor.chatting || actor.activityId) && <span className="absolute right-0 top-0 rounded-full bg-[#fffbed] px-1 text-xs" aria-label={actor.activityId ? "At an activity table" : "Chatting"}>{actor.activityId ? "✦" : "···"}</span>}
 </div>;
}
