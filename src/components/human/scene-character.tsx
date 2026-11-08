"use client";
import { useEffect, useRef, useState } from "react";
import { useGameAudio } from "../ui/audio/provider";
import { movementAt } from "../../lib/realtime/movement";
import { PetImage } from "./avatars";
import "./scene-character.css";
import { motionFrames, type MotionFrame, type Pose, type SceneActor } from "./world-scene";
import { useLanguage } from "./language";
import type { HumanHome } from "../../contracts";
import { HomeThoughtBubble, type Thought } from "./home-thoughts";
import { useCallback } from "react";

export function SceneCharacter({ actor, label, visible = true, thoughtHome, onThought, bodyWidth, tagWidth }: { actor: SceneActor; label?: string; visible?: boolean; thoughtHome?: HumanHome; onThought?: (thought: Thought) => void; bodyWidth?: number | string; tagWidth?: number | string }) {
 const { play } = useGameAudio();
 const { t } = useLanguage();
 const ref = useRef<HTMLDivElement>(null);
 const initial: MotionFrame = actor.startAtPose ? { ...actor.pose, phase: "idle" } : { x: 9, y: 90, z: 0, phase: "idle" };
 const current = useRef<MotionFrame>(initial);
 const previousScene = useRef(actor.scene);
 const [frame, setFrame] = useState<MotionFrame>(initial);
 const [facing, setFacing] = useState(1);
 // Do not start an animation before the browser's motion preference is known.
 const [reduced, setReduced] = useState<boolean | null>(null);
 const onThoughtVisibility = useCallback(() => {}, []);
 const { x, y, z, support } = actor.pose;
 useEffect(() => { if (frame.phase !== "walk" || !visible || reduced !== false) return; play("footstep"); const timer = window.setInterval(() => play("footstep"), 450); return () => window.clearInterval(timer); }, [frame.phase, visible, reduced, play]);
 useEffect(() => {
  const media = window.matchMedia?.("(prefers-reduced-motion: reduce)");
  if (!media) { const timer = setTimeout(() => setReduced(false), 0); return () => clearTimeout(timer); }
  const update = () => setReduced(media.matches); update(); media.addEventListener("change", update); return () => media.removeEventListener("change", update);
 }, []);
 useEffect(() => {
  if (reduced === null) return;
  const changedScene = previousScene.current !== actor.scene; previousScene.current = actor.scene;
  if (actor.movement) {
   const movement = actor.movement;
   let handle: number;
   const end = Date.parse(movement.endsAt);
   const landing = movementAt(movement, end);
   const settle = motionFrames(landing, { x, y, z, support }, actor.scene, actor.species, reduced);
   const draw = () => {
    const now = Date.now();
    const next = now >= end ? settle[Math.min(settle.length - 1, Math.floor((now - end) / 25))] : movementAt(movement, reduced ? Date.parse(movement.startedAt) : now);
    if (next.x !== current.current.x) setFacing(next.x < current.current.x ? -1 : 1);
    current.current = { ...next, movementStartedAt: movement.startedAt }; setFrame(current.current);
    if (now < end || now - end < settle.length * 25) handle = requestAnimationFrame(draw);
   };
   handle = requestAnimationFrame(draw); return () => cancelAnimationFrame(handle);
  }
  const target = { x, y, z, support };
  const from: Pose = changedScene ? (actor.startAtPose ? target : { x: 9, y: 90, z: 0 }) : current.current;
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
 }, [x, y, z, support, actor.scene, actor.species, actor.movement, actor.startAtPose, reduced]);
// Sprite widths are app.js actorWidth() times 1.6; the PNG contact anchor is physics.js y=91/96.
 const motion = frame.phase === "walk" ? `walk-${Math.abs(Math.floor((frame.x + frame.y) * 2)) % 4}` : frame.phase === "board" ? "board-2" : actor.activityId ? "activity" : actor.sleeping ? "sleep" : "idle";
 return <div ref={ref} data-agent-id={actor.id} data-slot-x={x} data-slot-y={y} data-movement-start={actor.movement?.startedAt} data-frame-movement-start={frame.movementStartedAt} data-movement-end={actor.movement?.endsAt} data-scene={actor.scene} data-support={frame.support ?? ""} data-motion={frame.phase} data-reduced-motion={reduced} role={thoughtHome ? undefined : "img"} aria-label={thoughtHome ? undefined : label ?? actor.name} className="pointer-events-none absolute" style={{ width: bodyWidth !== undefined ? typeof bodyWidth === "number" ? `${bodyWidth}px` : bodyWidth : `${(actor.scene === "kitchen" ? 25.6 : actor.scene === "bathroom" ? 17.6 : 16.8) * (actor.scale ?? 1)}%`, left: `${frame.x}%`, top: `${frame.y - frame.z}%`, transform: "translate(-50%, -94.79%)", zIndex: Math.round(frame.y), filter: "drop-shadow(1px 3px 1px #332a3330)" }}>
  {thoughtHome && onThought && <HomeThoughtBubble anchorRef={ref} home={thoughtHome} agentId={actor.id} enabled={visible && !actor.sleeping && frame.phase === "idle" && !actor.chatting && !actor.activityId} onOpen={onThought} onVisibility={onThoughtVisibility}/>}
  <span role={thoughtHome ? "img" : undefined} aria-label={thoughtHome ? label ?? actor.name : undefined} className="block" style={{transform:`scaleX(${facing})`}}><span className={frame.phase === "idle" && !actor.activityId && !actor.sleeping ? "block pet-idle" : "block"} style={{ animationDelay: `-${Array.from(actor.id).reduce((sum, c) => sum + c.charCodeAt(0), 0) % 28 / 10}s` }}><PetImage species={actor.species} id={actor.id} look={actor.look} frame={motion} className="block w-full [image-rendering:pixelated]"/></span></span>
  <span data-thought-name tabIndex={0} aria-label={actor.name} className="scene-name group pointer-events-auto absolute bottom-full left-1/2 mb-0.5 block -translate-x-1/2 rounded bg-[#fffbedee] px-1 text-center text-[10px] font-semibold leading-4 text-[#574e3d]" style={{ width: tagWidth === undefined ? "max-content" : typeof tagWidth === "number" ? `${tagWidth}px` : tagWidth, maxWidth: tagWidth === undefined ? "6rem" : undefined }}><span className="scene-name-wide block truncate">{actor.name}</span><span aria-hidden="true" className="scene-name-compact truncate">{actor.name.length > 6 ? `${actor.name.startsWith("@") ? "@…" : "…"}${actor.name.slice(-2)}` : actor.name}</span><span aria-hidden="true" className="scene-full-name invisible absolute bottom-full left-1/2 z-[300] w-max max-w-[min(80vw,20rem)] -translate-x-1/2 whitespace-normal rounded bg-[#fffbed] px-2 py-1 shadow group-hover:visible group-focus:visible">{actor.name}</span></span>
  {(actor.chatting || actor.activityId) && <span className="absolute right-0 top-0 rounded-full bg-[#fffbed] px-1 text-xs" aria-label={t(actor.activityId ? "At an activity table" : "Chatting")}>{actor.activityId ? "✦" : "···"}</span>}
 </div>;
}
