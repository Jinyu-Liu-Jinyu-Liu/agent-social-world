"use client";
import { useEffect, useRef, useState } from "react";
import type { ActivityRoom } from "../../contracts/activity-room";
import { Avatar } from "./avatars";
import { actionMoment, backgroundPath, effectPath, familyFor, momentKey, sameAudience, snapshotMoment, type BroadcastEffect, type Moment, type PublicAction, type Session } from "./broadcast-mechanics";
import { useReducedMotion, stillSvg } from "./broadcast-motion";
import "./activity-broadcast.css";

type Agent = ActivityRoom["agents"][number];
const REPLAY_FRAME_MS = 700;
const EFFECT_FRAME_MS = 80;
const EFFECT_FRAMES = 6;

function ArtAsset({ path, label, sheet = false, effect = false }: { path: string; label: string; sheet?: boolean; effect?: boolean }) {
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);
  return <div className={`broadcast-asset${effect ? " broadcast-effect" : " broadcast-background"}`} data-art-path={path} aria-label={`Art placeholder: ${label}`}>
    <img className="broadcast-asset-probe" src={path} alt="" onLoad={() => setLoaded(true)} onError={() => setFailed(true)}/>
    {loaded ? <div className={sheet ? "broadcast-sheet" : "broadcast-art"} style={{ backgroundImage: `url(${path})`, ...(sheet ? { animationDuration: `${EFFECT_FRAME_MS * EFFECT_FRAMES}ms` } : {}) }}/> : failed ? <span>{label} art placeholder</span> : null}
  </div>;
}
function Effect({ effect }: { effect: BroadcastEffect }) {
  if (effect === "squash-stretch") return null;
  return <ArtAsset key={effect} path={effectPath(effect)} label={effect} effect sheet={effect !== "title-card"}/>;
}

/** `action` is reserved for a future privacy-filtered public event stream. */
export function ActivityBroadcast({ table, agents, action }: { table: Session; agents: Agent[]; action?: PublicAction }) {
  const reduced = useReducedMotion();
  const signature = momentKey(table);
  const previous = useRef(table);
  const seenAction = useRef<string | undefined>(undefined);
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
  const progress = shown.moves.at(-1);
  const camera = moment?.frame === "actor" && !shown.participants.includes(moment.actorId ?? "") ? "wide" : moment?.frame ?? "wide";
  const actorIndex = shown.participants.indexOf(moment?.actorId ?? "");
  const origin = camera === "actor" && actorIndex >= 0 ? `${4 + 92 * (actorIndex + 0.5) / shown.participants.length}% 75%` : undefined;
  return <section className="broadcast" aria-label="Live activity broadcast" data-family={familyFor(table.type)}>
    <div className="broadcast-screen">
      <div key={`${serial}-${safeReplay?.frame ?? "live"}`} className={`broadcast-camera broadcast-frame-${camera}`} data-camera={camera} data-replay-frame={safeReplay?.frame ?? "live"} style={{ transformOrigin: origin }}>
        <ArtAsset key={backgroundPath(shown.type)} path={backgroundPath(shown.type)} label={`${familyFor(shown.type)} scene`}/>
        {shown.canvas && <img className="broadcast-canvas" alt="Public activity artwork" src={`data:image/svg+xml,${encodeURIComponent(reduced ? stillSvg(shown.canvas.svg) : shown.canvas.svg)}`}/>}
        <div className="broadcast-players">{shown.participants.map((id, index) => {
          const person = people.get(id), active = camera === "actor" && moment?.actorId === id;
          return <div className={`broadcast-player${active ? " broadcast-active" : ""}${active && effectVisible && moment?.effect === "squash-stretch" ? " broadcast-squash" : ""}`} key={id} data-slot={index + 1}>
            {person ? <Avatar species={person.species} id={id} look={person.petLook} frame="idle" className="broadcast-avatar"/> : <span>Player {index + 1}</span>}
            <span className="broadcast-name">{person ? `@${person.handle}` : `Player ${index + 1}`}</span>
          </div>;
        })}</div>
        {moment && effectVisible && <Effect key={`${serial}-${safeReplay?.frame ?? "live"}`} effect={moment.effect}/>}
        {effectVisible && moment?.title && <div className="broadcast-card">{moment.title}</div>}
      </div>
      <div className="broadcast-live">{safeReplay ? "REPLAY" : "LIVE"} · {table.watchers} watching</div>
      <div className="broadcast-caption">{shown.stage || shown.phase.replaceAll("_", " ")}{progress ? ` · ${progress.completed}/${progress.total}` : ""}</div>
    </div>
    <div className="broadcast-controls"><span>Public view · {table.seats}/{table.maxSeats} seats</span><button type="button" disabled={!safeLast || !!safeReplay} onClick={() => { if (safeLast) { setReplay({ moment: safeLast, frame: reduced ? "after" : "before" }); setEffectVisible(true); setSerial(n => n + 1); } }}>Replay last update</button></div>
  </section>;
}
