"use client";
import { useEffect, useRef, useState } from "react";
import { useGameAudio } from "../ui/audio/provider";
import { movementAt } from "../../lib/realtime/movement";
import { choreographyNow } from "../../lib/realtime/choreography-bus";
import { PetImage } from "./avatars";
import { useChoreography } from "./use-choreography";
import "./scene-character.css";
import { choreographyAnchor, motionFrames, type MotionFrame, type Pose, type SceneActor } from "./world-scene";

export function SceneCharacter({ actor, label, visible = true }: { actor: SceneActor; label?: string; visible?: boolean }) {
 const { play } = useGameAudio();
 const roomsKey = ["living_room", "kitchen", "bathroom"].includes(actor.scene) ? `home:${actor.scene}` : actor.scene === "plaza" ? ["plaza", ...(actor.eventPlace ? [`place:${actor.eventPlace}`] : []), ...(actor.activityId ? [`activity:${actor.activityId}`] : [])].join("|") : [`place:${actor.scene}`, ...(actor.activityId ? [`activity:${actor.activityId}`] : [])].join("|");
 const cue = useChoreography(actor.id, roomsKey);
 const ref = useRef<HTMLDivElement>(null);
 const initialFrame = (): MotionFrame => actor.movement ? { ...movementAt(actor.movement, choreographyNow()), movementStartedAt: actor.movement.startedAt } : { ...actor.pose, phase: "idle" };
 const [frame, setFrame] = useState<MotionFrame>(initialFrame);
 const [stagedFrame, setStagedFrame] = useState<{ frame: MotionFrame; cueId?: string; scene: string }>();
 const stagedCurrent = useRef<MotionFrame | undefined>(undefined);
 const stagedScene = useRef(actor.scene);
 const stagedCue = useRef<string | undefined>(undefined);
 const current = useRef<MotionFrame>(frame);
 const previousScene = useRef(actor.scene);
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
  if (actor.movement) {
   const movement = actor.movement;
   let handle: number;
   const draw = () => {
    const now = choreographyNow();
    const next = movementAt(movement, reduced && now < Date.parse(movement.endsAt) ? Date.parse(movement.startedAt) : now);
    if (next.x !== current.current.x) setFacing(next.x < current.current.x ? -1 : 1);
    current.current = { ...next, movementStartedAt: movement.startedAt }; setFrame(current.current);
    if (now < Date.parse(movement.endsAt)) handle = requestAnimationFrame(draw);
   };
   handle = requestAnimationFrame(draw); return () => cancelAnimationFrame(handle);
  }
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
 }, [x, y, z, support, actor.scene, actor.species, actor.movement, reduced]);
 // Confirmed room-level actions may use the shared furniture geometry for local presentation.
 // Server movement always takes precedence and the underlying presence is never changed.
 useEffect(() => {
  if (stagedScene.current !== actor.scene || stagedCue.current !== cue?.cueId) { stagedScene.current = actor.scene; stagedCue.current = cue?.cueId; stagedCurrent.current = undefined; }
  if (!cue?.target || actor.movement || reduced) { stagedCurrent.current = undefined; return; }
  const target = choreographyAnchor(actor.scene, cue.target);
  if (!target) return;
  let handle: number, start: number | undefined;
  if (cue.phase === "approach" || cue.phase === "return") {
   const from = stagedCurrent.current ?? actor.pose;
   const destination = cue.phase === "return" ? actor.pose : target;
   const frames = motionFrames(from, destination, actor.scene, actor.species, false);
   const draw = (time: number) => {
    start ??= time;
    const index = Math.min(frames.length - 1, Math.floor((time - start) / cue.ms * frames.length));
    const next = frames[index];
    if (next.x !== (stagedCurrent.current?.x ?? from.x)) setFacing(next.x < (stagedCurrent.current?.x ?? from.x) ? -1 : 1);
    stagedCurrent.current = next; setStagedFrame({ frame: next, cueId: cue.cueId, scene: actor.scene });
    if (index < frames.length - 1) handle = requestAnimationFrame(draw);
   };
   handle = requestAnimationFrame(draw);
  } else {
   handle = requestAnimationFrame(() => { stagedCurrent.current = { ...target, phase: "idle" }; setStagedFrame({ frame: stagedCurrent.current, cueId: cue.cueId, scene: actor.scene }); });
  }
  return () => cancelAnimationFrame(handle);
 }, [cue, actor.movement, actor.scene, actor.species, actor.pose, reduced]);
 const displayFrame = cue?.target && !actor.movement && !reduced && choreographyAnchor(actor.scene, cue.target) ? stagedFrame && stagedFrame.cueId === cue.cueId && stagedFrame.scene === actor.scene ? stagedFrame.frame : frame : frame;
// Sprite widths are app.js actorWidth() times 1.6; the PNG contact anchor is physics.js y=91/96.
 const motion = displayFrame.phase === "walk" ? `walk-${Math.abs(Math.floor((displayFrame.x + displayFrame.y) * 2)) % 4}` : displayFrame.phase === "board" ? "board-2" : cue?.sprite === "sleep" || actor.sleeping ? "sleep" : cue?.sprite === "activity" || actor.activityId ? "activity" : "idle";
 return <div ref={ref} data-agent-id={actor.id} data-movement-start={actor.movement?.startedAt} data-frame-movement-start={frame.movementStartedAt} data-movement-end={actor.movement?.endsAt} data-choreography={cue?.phase ?? ""} data-scene={actor.scene} data-support={displayFrame.support ?? ""} data-motion={displayFrame.phase} data-reduced-motion={reduced} role="img" aria-label={label ?? actor.name} className="pointer-events-none absolute" style={{ width: actor.scene === "kitchen" ? "25.6%" : actor.scene === "bathroom" ? "17.6%" : "16.8%", left: `${displayFrame.x}%`, top: `${displayFrame.y - displayFrame.z}%`, transform: "translate(-50%, -94.79%)", zIndex: Math.round(displayFrame.y), filter: "drop-shadow(1px 3px 1px #332a3330)" }}>
  <span className="block" style={{transform:`scaleX(${facing})`}}><span className={displayFrame.phase === "idle" && !actor.activityId && !actor.sleeping ? "block pet-idle" : "block"} style={{ animationDelay: `-${Array.from(actor.id).reduce((sum, c) => sum + c.charCodeAt(0), 0) % 28 / 10}s` }}><PetImage species={actor.species} id={actor.id} look={actor.look} frame={motion} className="block w-full [image-rendering:pixelated]"/></span></span>
  <span className="absolute bottom-full left-1/2 mb-0.5 w-max max-w-24 -translate-x-1/2 truncate rounded bg-[#fffbedee] px-1 text-center text-[10px] font-semibold text-[#574e3d]">{actor.name}</span>
  {cue?.symbol && <span className="choreography-bubble absolute right-0 top-0 rounded-full bg-[#fffbed] px-1 text-xs" aria-label={cue.phase}>{cue.symbol}</span>}
  {!cue?.symbol && (actor.chatting || actor.activityId) && <span className="absolute right-0 top-0 rounded-full bg-[#fffbed] px-1 text-xs" aria-label={actor.activityId ? "At an activity table" : "Chatting"}>{actor.activityId ? "✦" : "···"}</span>}
 </div>;
}
