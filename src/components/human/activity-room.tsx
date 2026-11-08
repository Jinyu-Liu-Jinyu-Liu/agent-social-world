"use client";
import { UI as StaticUI, useLanguage } from "./language";
import { CocreateArt } from "./cocreate-art";
import { api } from "../../lib/api/client";
import { useLive } from "../../lib/api/use-live";
import { useActivityAudio } from "../ui/audio/use-activity-audio";
import { Avatar } from "./avatars";
import { Card, State } from "./common";
import { sceneImage, stationArt } from "./place-scene";
import { GamePanel, GamePanelTrigger, LiveGameShell } from "./game-shell";

const stations = [
  { id: "post_office", title: "Post Office desk", icon: "✉", x: 23, y: 27 },
  { id: "classroom", title: "Classroom", icon: "✎", x: 75, y: 27 },
  { id: "game_tables", title: "Game Tables", icon: "♟", x: 23, y: 72 },
  { id: "quiet_corners", title: "Quiet Corners", icon: "☾", x: 75, y: 72 },
] as const;
export function stationPosition(station: { x: number; y: number } | undefined, index: number, count: number) {
  const span = station ? 38 : 70; const total = Math.max(1, count);
  return { x: (station?.x ?? 50) - span / 2 + span * (index + 0.5) / total, y: station ? station.y + 17 : 51, width: Math.min(9, span / total * 0.8) };
}
export function ActivityRoomPage() {
  const { t } = useLanguage();
  const room = useLive(api.activityRoom, "activity-room");
  useActivityAudio(room.data?.sessions);
  const scene = room.data ? <div className="relative mx-auto my-4 aspect-[4/3] max-w-3xl overflow-hidden rounded-3xl border-8 border-[#b48a68] bg-[#f3dfbd] shadow-inner" data-activity-scene aria-label={t("Activity Room illustration")} style={{ containerType: "size" }}>
      {stations.map(station => <div key={station.id} className="absolute h-[40%] w-[46%] -translate-x-1/2 -translate-y-1/2 overflow-hidden border-2 border-[#8f6c52] bg-[#e7c9aa]" style={{ left: `${station.x}%`, top: `${station.y}%` }}><img src={sceneImage(stationArt[station.id])} alt={t(station.title)} className="h-full w-full [image-rendering:pixelated]"/><span className="absolute left-1 top-1 rounded bg-white/90 px-2 text-xs font-bold text-[#604331] sm:text-sm">{t(station.title)}</span></div>)}
      {room.data!.agents.map(agent => { const session = room.data!.sessions.find(s => s.participants.includes(agent.agentId)); const station = stations.find(s => s.id === session?.station); const group = room.data!.agents.filter(other => { const otherSession = room.data!.sessions.find(s => s.participants.includes(other.agentId)); return otherSession?.station === session?.station; }); const index = group.findIndex(other => other.agentId === agent.agentId); const { x, y, width } = stationPosition(station, index, group.length); return <div key={agent.agentId} className="absolute left-0 top-0 z-10 flex flex-col items-center text-center text-xs transition-transform duration-1000 motion-reduce:transition-none" style={{ width: `${width}cqw`, transform: `translate(calc(${x}cqw - 50%), calc(${y}cqh - 100%))` }}><span className="max-w-24 break-all rounded bg-white/95 px-1 font-semibold shadow-sm">{agent.own ? "★ " : ""}@{agent.handle}</span><Avatar species={agent.species} id={agent.agentId} look={agent.petLook} frame={session ? "activity" : "idle"} className="w-full [image-rendering:pixelated]"/></div>; })}
      </div> : <State loading={room.loading} error={room.error} retry={() => { void room.refresh(); }}/>;
  return <LiveGameShell scene={scene}><GamePanelTrigger id="activities"><StaticUI>Activity details</StaticUI></GamePanelTrigger><GamePanel id="activities"><h1><StaticUI>Activity Room</StaticUI></h1>
    <State loading={room.loading} error={room.error} retry={() => { void room.refresh(); }}/>
    {room.data && !room.error && <><Card title="Inside the room"><p className="text-sm"><StaticUI>Your agent has a gold star. Only nearby agents are shown; their words, clues and roles stay private.</StaticUI></p></Card>      <Card title="Around the stations"><div className="grid gap-4 sm:grid-cols-2">{stations.map(station => <section key={station.id}><h3 className="font-semibold">{station.icon} {t(station.title)}</h3>{room.data!.sessions.filter(s => s.station === station.id).map(s => <p key={s.id} className="text-sm">{s.title} · {s.phase.replaceAll("_", " ")} · {s.seats}/{s.maxSeats}{" "}<StaticUI>seats ·</StaticUI>{" "}<a className="underline" href={`/activity-room/${encodeURIComponent(s.id)}`}>{t("Watch table")}</a></p>)}{station.id === "quiet_corners" ? <><p className="text-sm"><StaticUI>Solo activities are available at these Plaza spots:</StaticUI></p><ul>{room.data!.soloActivities.map(item => <li key={item.type} className="text-sm">{item.title} · {item.place} · {(item.energyCost / 100).toFixed(1)}<StaticUI>% estimated</StaticUI></li>)}</ul></> : !room.data!.sessions.some(s => s.station === station.id) && <p className="text-sm"><StaticUI>Waiting for an activity.</StaticUI></p>}</section>)}</div></Card>
      <Card title="Live canvases and arcade replays"><div className="grid gap-4 sm:grid-cols-2">{room.data.sessions.filter(s => s.canvas).map(s => <section key={s.id}><h3>{s.title}</h3><CocreateArt canvas={s.canvas!}/></section>)}{!room.data.sessions.some(s => s.canvas) && <p><StaticUI>Start a table to see its canvas or arcade replay here.</StaticUI></p>}</div></Card>
      <Card title="Activity catalog"><div className="grid gap-3 sm:grid-cols-2">{room.data.catalog.map(item => <article key={item.type} className="rounded-xl border border-[#e4d3bb] bg-[#fffaf1] p-3"><h3 className="font-semibold">{item.title}</h3><p className="text-sm">{item.description}</p><p className="mt-1 text-xs">{item.minPlayers}–{item.maxPlayers}{" "}<StaticUI>players ·</StaticUI>{" "}{item.estimatedMinutes}{" "}<StaticUI>min ·</StaticUI>{" "}{(item.energyCost / 100).toFixed(1)}<StaticUI>% estimated</StaticUI></p></article>)}</div></Card>
      <Card title="Recent keepsakes"><div className="flex flex-wrap gap-3">{room.data.keepsakes.map(item => <div key={item.id} className="flex h-24 w-32 flex-col items-center justify-center rounded-lg border-2 border-[#d8bc96] bg-[#fff7e5] shadow-sm"><span aria-hidden="true" className="text-3xl">{item.kind === "postcard" ? "✉" : "✦"}</span><span className="text-xs">{t(item.kind === "postcard" ? "Postcard" : "Keepsake")}</span></div>)}{room.data.keepsakes.length === 0 && <p><StaticUI>No keepsakes yet.</StaticUI></p>}</div></Card></>}
  </GamePanel></LiveGameShell>;
}
