"use client";
import { useEffect, useRef, useState } from "react";
import { api } from "../../lib/api/client";
import { useLive } from "../../lib/api/use-live";
import type { ActivityRoom } from "../../contracts/activity-room";
import { SceneCharacter } from "./scene-character";
import { choreographyNow, subscribeChoreography } from "../../lib/realtime/choreography-bus";
import { personalSpace } from "./personal-space";
import type { SceneActor } from "./world-scene";
import { actionMoment, choreographyMoment, backgroundPath, effectPath, familyFor, momentKey, sameAudience, snapshotMoment, type BroadcastEffect, type Moment, type PublicAction, type Session } from "./broadcast-mechanics";
import { useReducedMotion, stillSvg } from "./broadcast-motion";
import "./activity-broadcast.css";

type Agent = ActivityRoom["agents"][number];
const REPLAY_FRAME_MS = 700;
const EFFECT_FRAME_MS = 80;
const EFFECT_FRAMES = 6;

function ArtAsset({ path, label, sheet = false, effect = false, position }: { path: string; label: string; sheet?: boolean; effect?: boolean; position?: { x: number; y: number } }) {
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);
  return <div className={`broadcast-asset${effect ? " broadcast-effect" : " broadcast-background"}`} data-art-path={path} aria-label={`Art placeholder: ${label}`} style={position ? { left: `${position.x}%`, top: `${position.y}%`, right: "auto", bottom: "auto", width: "20%", height: "20%", transform: "translate(-50%, -100%)" } : undefined}>
    <img className="broadcast-asset-probe" src={path} alt="" onLoad={() => setLoaded(true)} onError={() => setFailed(true)}/>
    {loaded ? <div className={sheet ? "broadcast-sheet" : "broadcast-art"} style={{ backgroundImage: `url(${path})`, ...(sheet ? { animationDuration: `${EFFECT_FRAME_MS * (EFFECT_FRAMES - 1)}ms` } : {}) }}/> : failed ? <span>{label} art placeholder</span> : null}
  </div>;
}
function Effect({ effect, position }: { effect: BroadcastEffect; position?: { x: number; y: number } }) {
  if (effect === "squash-stretch") return null;
  return <ArtAsset key={effect} path={effectPath(effect)} label={effect} effect sheet={effect !== "title-card"} position={position}/>;
}

/** Viewer-scoped choreography drives actor cuts; detailed action cues are optional. */
export function ActivityBroadcast({ table, agents, action }: { table: Session; agents: Agent[]; action?: PublicAction }) {
  const plaza = useLive(api.plaza, "plaza");
  const reduced = useReducedMotion();
  const signature = momentKey(table);
  const previous = useRef(table);
  const seenAction = useRef<string | undefined>(undefined);
  const currentTable = useRef(table);
  const seenCues = useRef(new Set<string>());
  const [last, setLast] = useState<Moment>();
  const [replay, setReplay] = useState<{ moment: Moment; frame: "before" | "after" }>();
  const [serial, setSerial] = useState(0);
  const [effectVisible, setEffectVisible] = useState(false);
  useEffect(() => {
    const old = previous.current;
    previous.current = table;
    if (!sameAudience(old, table)) { setLast(undefined); setReplay(undefined); return; }
    const change = snapshotMoment(old, table);
    if (change) { setLast(change); setReplay(undefined); setEffectVisible(true); setSerial(n => n + 1); }
  // Only changes in public scene data or the audience are significant.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signature, table.id, table.linesAllowed, JSON.stringify(table.participants)]);
  useEffect(() => { currentTable.current = table; }, [table]);
  useEffect(() => {
    seenCues.current.clear();
    const stop = table.participants.map(id => subscribeChoreography(id, cue => {
      const key = `${cue.room}:${cue.seq}`;
      if (seenCues.current.has(key) || choreographyNow() - Date.parse(cue.at) > 5000) return;
      const change = choreographyMoment(cue, currentTable.current);
      if (!change) return;
      seenCues.current.add(key);
      // Keep the bounded page-local deduplication set from growing indefinitely.
      if (seenCues.current.size > 100) seenCues.current.delete(seenCues.current.values().next().value!);
      setLast(change); setReplay(undefined); setEffectVisible(true); setSerial(n => n + 1);
    }));
    return () => { for (const unsubscribe of stop) unsubscribe(); };
    // Re-subscribe when the authorized table or its visible participants change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [table.id, JSON.stringify(table.participants)]);
  useEffect(() => {
    if (!action || seenAction.current === action.id) return;
    seenAction.current = action.id;
    const change = actionMoment(action, table);
    // The optional input represents an external public event, not derived display state.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (change) { setLast(change); setReplay(undefined); setEffectVisible(true); setSerial(n => n + 1); }
  }, [action, table]);
  useEffect(() => {
    if (!replay) return;
    const timer = setTimeout(() => {
      if (replay.frame === "before") { setReplay({ ...replay, frame: "after" }); setEffectVisible(true); setSerial(n => n + 1); }
      else setReplay(undefined);
    }, REPLAY_FRAME_MS);
    return () => clearTimeout(timer);
  }, [replay]);
  useEffect(() => {
    if (!effectVisible) return;
    const timer = setTimeout(() => setEffectVisible(false), EFFECT_FRAME_MS * EFFECT_FRAMES);
    return () => clearTimeout(timer);
  }, [serial, effectVisible]);
  const safeLast = last && sameAudience(last.after, table) ? last : undefined;
  const safeReplay = replay && sameAudience(replay.moment.after, table) ? replay : undefined;
  const shown = safeReplay ? safeReplay.moment[safeReplay.frame] : table;
  const moment = safeReplay?.moment ?? safeLast;
  const people = new Map(agents.map(agent => [agent.agentId, agent]));
  const actors: SceneActor[] = shown.participants.flatMap(id => {
    const person = people.get(id);
    return person ? [{ id, name: plaza.data?.agents.find(agent => agent.agentId === id)?.name?.trim() || `@${person.handle}`, handle: person.handle, species: person.species, look: person.petLook, scene: "activity-room", pose: { x: 50, y: 70, z: 0 }, idle: false, activityId: shown.id, startAtPose: true }] : [];
  });
  // Match SceneActors' deterministic slots while retaining an individual layer for event animation.
  const slots = personalSpace(actors, 1000, 562.5, 80);
  const focus = slots.find(slot => slot.id === moment?.actorId);
  const progress = shown.moves.at(-1);
  const camera = moment?.frame === "actor" && !focus ? "wide" : moment?.frame ?? "wide";
  const origin = camera === "actor" && focus ? `${focus.x}% ${focus.y}%` : undefined;
  const emanata = moment && ["sweat", "exclamation", "question", "sparkles", "hearts", "storm-cloud"].includes(moment.effect);
  const effectPosition = emanata && focus ? { x: focus.x, y: focus.y - focus.body / 562.5 * 100 } : undefined;
  return <section className="broadcast" aria-label="Live activity broadcast" data-family={familyFor(table.type)}>
    <div className="broadcast-screen">
      <div key={`${serial}-${safeReplay?.frame ?? "live"}`} className={`broadcast-camera broadcast-frame-${camera}`} data-camera={camera} data-replay-frame={safeReplay?.frame ?? "live"} style={{ transformOrigin: origin }}>
        <ArtAsset key={backgroundPath(shown.type)} path={backgroundPath(shown.type)} label={`${familyFor(shown.type)} scene`}/>
        {shown.canvas && <img className="broadcast-canvas" alt="Public activity artwork" src={`data:image/svg+xml,${encodeURIComponent(reduced ? stillSvg(shown.canvas.svg) : shown.canvas.svg)}`}/>}
        <div className="broadcast-players" aria-label="Table participants">{actors.map(actor => {
          const slot = slots.find(value => value.id === actor.id);
          if (!slot) return null;
          const active = camera === "actor" && moment?.actorId === actor.id;
          return <div className={`broadcast-actor-layer${active && effectVisible && moment?.effect === "squash-stretch" ? " broadcast-squash" : ""}`} key={actor.id} style={{ transformOrigin: `${slot.x}% ${slot.y}%` }}>
            <SceneCharacter actor={{ ...actor, pose: { x: slot.x, y: slot.y, z: 0 } }} bodyWidth={`${slot.body / 10}%`} tagWidth={`${slot.tag / slot.body * 100}%`}/>
          </div>;
        })}</div>
        {moment && effectVisible && <Effect key={`${serial}-${safeReplay?.frame ?? "live"}`} effect={moment.effect} position={effectPosition}/>}
        {effectVisible && moment?.title && <div className="broadcast-card">{moment.title}</div>}
      </div>
      <div className="broadcast-live">{safeReplay ? "REPLAY" : "LIVE"} · {table.watchers} watching</div>
      <div className="broadcast-caption">{shown.stage || shown.phase.replaceAll("_", " ")}{progress ? ` · ${progress.completed}/${progress.total}` : ""}</div>
    </div>
    <div className="broadcast-controls"><span>Public view · {table.seats}/{table.maxSeats} seats</span><button type="button" disabled={!safeLast || !!safeReplay} onClick={() => { if (safeLast) { setReplay({ moment: safeLast, frame: reduced ? "after" : "before" }); setEffectVisible(true); setSerial(n => n + 1); } }}>Replay last update</button></div>
  </section>;
}
