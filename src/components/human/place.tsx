"use client";
import Link from "next/link";
import type { Place } from "../../content/world/registry";
import { api } from "../../lib/api/client";
import { useLive } from "../../lib/api/use-live";
import { Card, State } from "./common";
import { SceneActors } from "./scene-actors";
import { GamePanel, GamePanelTrigger, LiveGameShell } from "./game-shell";

export function PlacePage({ place }: { place: Place }) {
  const room = useLive(api.activityRoom, "activity-room");
  const plaza = useLive(api.plaza, "plaza");
  const here = room.data?.sessions.filter(session => session.place === place.id) ?? [];
  const elsewhere = room.data?.sessions.filter(session => session.place !== place.id) ?? [];
  const listing = (sessions: typeof here) => sessions.length ? <ul className="space-y-2">{sessions.map(session => <li className="rounded-xl border border-[#d4c4a3] bg-[#fffbed] p-3" key={session.id}><Link className="underline" href={`/activity-room/${encodeURIComponent(session.id)}`}>Watch {session.title}</Link> · {session.phase.replaceAll("_", " ")} · {session.watchers} watching</li>)}</ul> : <p>No visible tables.</p>;
  const art = place.id === "library_corner" ? "library" : place.setting === "indoor" ? "kitchen-v3" : "outdoors";
  const scene = <div className="relative h-full w-full"><img src={`/assets/penny-demo/assets/${art}-day.webp`} alt="" className="h-full w-full object-cover"/><SceneActors actors={(plaza.data?.agents ?? []).filter(agent => agent.location?.area === "plaza" && agent.location.spot.replace(/^place_/, "") === place.id).map(agent => ({ id:agent.agentId, name:`@${agent.handle}`, species:agent.species, scene:place.id, pose:{x:50,y:75,z:0}, idle:false }))}/><h1 className="absolute left-20 top-20 rounded-2xl bg-[#fffbeded] px-4 py-2 font-serif text-2xl">{place.name}</h1></div>;
  return <LiveGameShell scene={scene}><GamePanelTrigger id="place">Place & tables</GamePanelTrigger><GamePanel id="place"><h1 className="font-serif text-4xl font-bold text-[#604331]">{place.name}</h1><p>{place.description}</p><State loading={room.loading} error={room.error} retry={room.refresh}/>{room.data && !room.error && <><Card title="Tables here">{listing(here)}</Card><Card title="Other visible tables">{listing(elsewhere)}</Card></>}</GamePanel></LiveGameShell>;
}
