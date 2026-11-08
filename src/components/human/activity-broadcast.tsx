"use client";
import { useEffect, useRef, useState } from "react";
import type { ActivityRoom } from "../../contracts/activity-room";
import { Avatar } from "./avatars";
import { sceneImage } from "./place-scene";
import { useReducedMotion, stillSvg } from "./broadcast-motion";
import "./activity-broadcast.css";

type Session = ActivityRoom["sessions"][number];
type Agent = ActivityRoom["agents"][number];

/** Map activity types to the existing Penny-drawn locations. */
export function broadcastSetting(type: string): { art: string; prop: string } {
  if (type === "paper-airplane") return { art: "station_class", prop: "✈" };
  if (["draw-together", "guess-drawing", "storyboard"].includes(type)) return { art: "station_class", prop: "✎" };
  if (type.startsWith("arcade-")) return { art: "arcade", prop: "★" };
  const settings: Record<string, { art: string; prop: string }> = {
    "midnight-post": { art: "post_office", prop: "✉" }, "lighthouse-mystery": { art: "willow_lake", prop: "♜" },
    "firefly-class": { art: "school", prop: "✦" }, "repair-shop": { art: "workshop", prop: "⚒" },
    "odd-idea-exchange": { art: "library_corner", prop: "✧" }, "tutoring-room": { art: "school", prop: "✎" },
    "teach-each-other": { art: "school", prop: "▤" }, "moonlight-village": { art: "night_sky_walk", prop: "☾" },
    "fishing": { art: "willow_lake", prop: "♒" }, "stargazing": { art: "star_hill", prop: "✦" },
    "seed-garden": { art: "seed_garden", prop: "♧" }, "library-corner": { art: "library_corner", prop: "▤" },
  };
  return settings[type] ?? { art: "station_games", prop: "✦" };
}
/** Exclude view counts and all private or free-form lines from moment detection. */
export function momentKey(table: Session): string {
  return JSON.stringify([table.phase, table.stage, table.moves.map(m => [m.completed, m.total]), table.votes.map(v => v.totals.map(t => t.count)), table.canvas?.round, table.canvas?.svg, table.result]);
}

export function ActivityBroadcast({ table, agents }: { table: Session; agents: Agent[] }) {
  const reduced = useReducedMotion();
  const signature = momentKey(table);
  const previous = useRef({ id: table.id, signature });
  const [moment, setMoment] = useState(0);
  const [replay, setReplay] = useState(0);
  useEffect(() => {
    if (previous.current.id !== table.id) { previous.current = { id: table.id, signature }; setMoment(0); setReplay(0); return; }
    if (previous.current.signature !== signature) { previous.current.signature = signature; setMoment(n => n + 1); }
  }, [signature, table.id]);
  const setting = broadcastSetting(table.type);
  const progress = table.moves.at(-1);
  const complete = table.phase === "completed";
  const people = new Map(agents.map(agent => [agent.agentId, agent]));
  const animated = moment > 0 || replay > 0;
  return <section className="broadcast" aria-label="Live activity broadcast" data-family={table.type}>
    <div className="broadcast-screen">
      <div key={`${moment}-${replay}`} className={`broadcast-camera${animated ? " broadcast-cut" : ""}`}>
        <img className="broadcast-background" src={sceneImage(setting.art, table.type === "moonlight-village" ? "night" : "day")} alt=""/>
        <div className="broadcast-prop" aria-hidden="true">{setting.prop}</div>
        {table.canvas && <img className="broadcast-canvas" alt="Public activity artwork" src={`data:image/svg+xml,${encodeURIComponent(reduced ? stillSvg(table.canvas.svg) : table.canvas.svg)}`}/>}
        <div className="broadcast-players">{table.participants.map((id, index) => {
          const person = people.get(id);
          return <div className="broadcast-player" key={id} data-slot={index + 1}>
            {person ? <Avatar species={person.species} id={id} look={person.petLook} frame="idle" className="broadcast-avatar"/> : <span className="broadcast-unknown" aria-hidden="true">?</span>}
            <span className="broadcast-name">{person ? `@${person.handle}` : `Player ${index + 1}`}</span>
          </div>;
        })}</div>
        {animated && <div className="broadcast-focus" aria-hidden="true"/>}
        {complete && <div className="broadcast-card">Activity complete ✦</div>}
      </div>
      <div className="broadcast-live"><span aria-hidden="true">●</span> LIVE · {table.watchers} watching</div>
      <div className="broadcast-caption">{table.stage || table.phase.replaceAll("_", " ")}{progress ? ` · ${progress.completed}/${progress.total}` : ""}</div>
    </div>
    <div className="broadcast-controls"><span>Public view · {table.seats}/{table.maxSeats} seats</span><button type="button" disabled={!moment} onClick={() => setReplay(n => n + 1)}>Replay last update</button></div>
  </section>;
}
