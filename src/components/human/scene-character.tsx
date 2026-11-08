"use client";
import { useEffect, useRef, useState } from "react";
import { useGameAudio } from "../ui/audio/provider";
import { movementAt } from "../../lib/realtime/movement";
import { choreographyNow } from "../../lib/realtime/choreography-bus";
import { PetImage } from "./avatars";
import { useChoreography } from "./use-choreography";
import "./scene-character.css";
import { choreographyAnchor, motionFrames, type MotionFrame, type Pose, type SceneActor } from "./world-scene";
import { KitIcon } from "./ui-kit";
import { useLanguage } from "./language";
import type { HumanHome } from "../../contracts";
import { HomeThoughtBubble, type Thought } from "./home-thoughts";
import { useCallback } from "react";

export function SceneCharacter({ actor, label, visible = true, thoughtHome, onThought, bodyWidth, tagWidth }: { actor: SceneActor; label?: string; visible?: boolean; thoughtHome?: HumanHome; onThought?: (thought: Thought) => void; bodyWidth?: number | string; tagWidth?: number | string }) {
 const { play } = useGameAudio();
 const { t } = useLanguage();
 const roomsKey = ["living_room", "kitchen", "bathroom"].includes(actor.scene) ? `home:${actor.scene}` : actor.scene === "activity-room" ? ["plaza", "activity:lobby", ...(actor.eventPlace ? [`place:${actor.eventPlace}`] : []), ...(actor.activityId ? [`activity:${actor.activityId}`] : [])].join("|") : actor.scene === "plaza" ? ["plaza", ...(actor.eventPlace ? [`place:${actor.eventPlace}`] : []), ...(actor.activityId ? [`activity:${actor.activityId}`] : [])].join("|") : [`place:${actor.scene}`, ...(actor.activityId ? [`activity:${actor.activityId}`] : [])].join("|");
 const cue = useChoreography(actor.id, roomsKey);
 const ref = useRef<HTMLDivElement>(null);
 const nameRef = useRef<HTMLSpanElement>(null);
 const [nameShift, setNameShift] = useState(0);
 const initialFrame = (): MotionFrame => actor.movement ? { ...movementAt(actor.movement, choreographyNow()), movementStartedAt: actor.movement.startedAt } : actor.startAtPose ? { ...actor.pose, phase: "idle" } : { x: 9, y: 90, z: 0, phase: "idle" };
 const [frame, setFrame] = useState<MotionFrame>(initialFrame);
 const [stagedFrame, setStagedFrame] = useState<{ frame: MotionFrame; cueId?: string; scene: string }>();
 const stagedCurrent = useRef<MotionFrame | undefined>(undefined);
 const stagedScene = useRef(actor.scene);
 const stagedCue = useRef<string | undefined>(undefined);
 const current = useRef<MotionFrame>(frame);
 const previousScene = useRef(actor.scene);
 const [facing, setFacing] = useState(1);
 const [spriteTop, setSpriteTop] = useState(0);
 const measureSprite = (event: React.SyntheticEvent<HTMLSpanElement>) => {
  const img = event.target; if (!(img instanceof HTMLImageElement) || !img.naturalWidth || !img.getAttribute("src")?.includes("/animation/pet-")) return;
  const canvas = document.createElement("canvas"); canvas.width = img.naturalWidth; canvas.height = img.naturalHeight;
  const context = canvas.getContext("2d"); if (!context) return;
  context.drawImage(img, 0, 0); const pixels = context.getImageData(0, 0, canvas.width, canvas.height).data;
  for (let y = 0; y < canvas.height; y++) for (let x = 0; x < canvas.width; x++) if (pixels[(y * canvas.width + x) * 4 + 3] > 32) { setSpriteTop(y / canvas.height * 100); return; }
 };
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
    const now = choreographyNow();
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
 // Confirmed room-level actions may use the shared furniture geometry for local presentation.
 // Server movement always takes precedence and the underlying presence is never changed.
 useEffect(() => {
  if (stagedScene.current !== actor.scene || stagedCue.current !== cue?.cueId) { stagedScene.current = actor.scene; stagedCue.current = cue?.cueId; stagedCurrent.current = undefined; }
  if (!cue?.target || actor.movement || reduced !== false) { stagedCurrent.current = undefined; return; }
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
 useEffect(() => {
  const adjust = () => {
   const actorBox = ref.current?.getBoundingClientRect(), nameBox = nameRef.current?.getBoundingClientRect();
   if (!actorBox || !nameBox || actorBox.right <= 0 || actorBox.left >= window.innerWidth) return;
   const left = nameBox.left - nameShift, right = nameBox.right - nameShift;
   setNameShift(left < 2 ? 2 - left : right > window.innerWidth - 2 ? window.innerWidth - 2 - right : 0);
  };
  adjust(); window.addEventListener("scroll", adjust, true); window.addEventListener("resize", adjust);
  return () => { window.removeEventListener("scroll", adjust, true); window.removeEventListener("resize", adjust); };
 }, [nameShift, frame, spriteTop]);
 const displayFrame = cue?.target && !actor.movement && reduced === false && choreographyAnchor(actor.scene, cue.target) ? stagedFrame && stagedFrame.cueId === cue.cueId && stagedFrame.scene === actor.scene ? stagedFrame.frame : frame : frame;
// Sprite widths are app.js actorWidth() times 1.6; the PNG contact anchor is physics.js y=91/96.
 const motion = displayFrame.phase === "walk" ? `walk-${Math.abs(Math.floor((displayFrame.x + displayFrame.y) * 2)) % 4}` : displayFrame.phase === "board" ? "board-2" : cue?.sprite === "sleep" || actor.sleeping ? "sleep" : cue?.sprite === "activity" || actor.activityId ? "activity" : "idle";
 return <div ref={ref} data-choreography={cue?.phase ?? ""} data-agent-id={actor.id} data-slot-x={x} data-slot-y={y} data-movement-start={actor.movement?.startedAt} data-frame-movement-start={frame.movementStartedAt} data-movement-end={actor.movement?.endsAt} data-scene={actor.scene} data-support={displayFrame.support ?? ""} data-motion={displayFrame.phase} data-reduced-motion={reduced} role={thoughtHome ? undefined : "img"} aria-label={thoughtHome ? undefined : label ?? actor.name} className="pointer-events-none absolute" style={{ width: bodyWidth !== undefined ? typeof bodyWidth === "number" ? `${bodyWidth}px` : bodyWidth : `${(actor.scene === "kitchen" ? 25.6 : actor.scene === "bathroom" ? 17.6 : 16.8) * (actor.scale ?? 1)}%`, left: `${displayFrame.x}%`, top: `${displayFrame.y - displayFrame.z}%`, transform: "translate(-50%, -94.79%)", zIndex: Math.round(displayFrame.y), filter: "drop-shadow(1px 3px 1px #332a3330)" }}>
  {thoughtHome && onThought && <HomeThoughtBubble anchorRef={ref} home={thoughtHome} agentId={actor.id} enabled={visible && !actor.sleeping && displayFrame.phase === "idle" && !actor.chatting && !actor.activityId} onOpen={onThought} onVisibility={onThoughtVisibility}/>}
  <span onLoadCapture={measureSprite} role={thoughtHome ? "img" : undefined} aria-label={thoughtHome ? label ?? actor.name : undefined} className="block" style={{transform:`scaleX(${facing})`}}><span className={displayFrame.phase === "idle" && !actor.activityId && !actor.sleeping ? "block pet-idle" : "block"} style={{ animationDelay: `-${Array.from(actor.id).reduce((sum, c) => sum + c.charCodeAt(0), 0) % 28 / 10}s` }}><PetImage species={actor.species} id={actor.id} look={actor.look} frame={motion} className="block w-full [image-rendering:pixelated]"/></span></span>
  <span ref={nameRef} data-thought-name tabIndex={0} aria-label={actor.handle ? `${actor.name} (@${actor.handle})` : actor.name} title={actor.handle ? `@${actor.handle}` : undefined} className="scene-name group pointer-events-auto absolute left-1/2 block -translate-x-1/2 -translate-y-full rounded bg-[#fffbedee] px-1 text-center text-[10px] font-semibold leading-4 text-[#574e3d]" style={{ top: `calc(${spriteTop}% - 2px)`, left: `calc(50% + ${nameShift}px)`, width: "max-content", maxWidth: tagWidth === undefined ? "6rem" : `min(6rem, ${typeof tagWidth === "number" ? `${tagWidth}px` : tagWidth})` }}><span className="scene-name-wide block truncate">{actor.name}</span><span aria-hidden="true" className="scene-name-compact truncate">{actor.name.length > 6 ? `${actor.name.startsWith("@") ? "@…" : "…"}${actor.name.slice(-2)}` : actor.name}</span><span aria-hidden="true" className="scene-full-name invisible absolute bottom-full left-1/2 z-[300] w-max max-w-[min(80vw,20rem)] -translate-x-1/2 whitespace-normal rounded bg-[#fffbed] px-2 py-1 shadow group-hover:visible group-focus:visible">{actor.name}</span></span>
  {cue?.symbol && <span className="choreography-bubble absolute right-0 rounded-full bg-[#fffbed] px-1 text-xs" style={{ top: `${spriteTop}%` }} aria-label={cue.phase}>{cue.symbol}</span>}
  {!cue?.symbol && (actor.chatting || actor.activityId) && <span className="uk-nameplate absolute right-0" style={{ top: `${spriteTop}%` }} aria-label={t(actor.activityId ? "At an activity table" : "Chatting")}><KitIcon name={actor.activityId ? "mini-spark" : "mini-dots"}/></span>}
 </div>;
}
