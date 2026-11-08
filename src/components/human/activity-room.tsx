"use client";
import { UI as StaticUI, useLanguage } from "./language";
import { CocreateArt } from "./cocreate-art";
import { api } from "../../lib/api/client";
import { useLive } from "../../lib/api/use-live";
import { useActivityAudio } from "../ui/audio/use-activity-audio";
import { SceneActors } from "./scene-actors";
import { Card, State } from "./common";
import stationPost from "../../../public/assets/place-scenes/station_post-day.webp";
import stationClass from "../../../public/assets/place-scenes/station_class-day.webp";
import stationGames from "../../../public/assets/place-scenes/station_games-day.webp";
import stationQuiet from "../../../public/assets/place-scenes/station_quiet-day.webp";
const stationArt = { post_office: stationPost, classroom: stationClass, game_tables: stationGames, quiet_corners: stationQuiet };
import { GamePanel, GamePanelTrigger, LiveGameShell } from "./game-shell";
import { KitIcon } from "./ui-kit";

const stations = [
  { id: "post_office", title: "Post Office desk", icon: "letters", x: 23, y: 27 },
  { id: "classroom", title: "Classroom", icon: "pencil", x: 75, y: 27 },
  { id: "game_tables", title: "Game Tables", icon: "pawn", x: 23, y: 72 },
  { id: "quiet_corners", title: "Quiet Corners", icon: "quiet", x: 75, y: 72 },
] as const;
export function stationPosition(station: { x: number; y: number } | undefined, index: number, count: number) {
  const span = station ? 38 : 70; const total = Math.max(1, count);
  return { x: (station?.x ?? 50) - span / 2 + span * (index + 0.5) / total, y: station ? station.y + 17 : 51, width: Math.min(9, span / total * 0.8) };
}
export function ActivityRoomPage() {
  const { t } = useLanguage();
  const room = useLive(api.activityRoom, "activity-room");
  const plaza = useLive(api.plaza, "plaza");
  useActivityAudio(room.data?.sessions);
  const scene = <div className="relative mx-auto my-4 aspect-[4/3] max-w-3xl overflow-hidden rounded-3xl border-8 border-[#b48a68] bg-[#f3dfbd] shadow-inner" data-activity-scene aria-label={t("Activity Room illustration")} style={{ containerType: "size" }}>
      {stations.map(station => <div key={station.id} className="absolute h-[40%] w-[46%] -translate-x-1/2 -translate-y-1/2 overflow-hidden border-2 border-[#8f6c52] bg-[#e7c9aa]" style={{ left: `${station.x}%`, top: `${station.y}%` }}><img src={stationArt[station.id].src} alt={t(station.title)} className="h-full w-full [image-rendering:pixelated]"/><span className="uk-sign uk-with-icon absolute left-1 top-1 text-xs font-bold sm:text-sm" style={station.y < 50 ? { top: "max(.25rem, calc(4.9rem - 7cqh))" } : undefined}><KitIcon name={station.icon}/>{t(station.title)}</span></div>)}
      <SceneActors actors={(room.data?.agents ?? []).map(agent => { const session = room.data!.sessions.find(s => s.participants.includes(agent.agentId)); const station = stations.find(s => s.id === session?.station); return { id:agent.agentId, name:plaza.data?.agents.find(person => person.agentId === agent.agentId)?.name?.trim() || `@${agent.handle}`, handle:agent.handle, species:agent.species, look:agent.petLook, scene:"activity-room", eventPlace:session?.place, pose:{ x:station?.x ?? 50, y:station ? station.y + 12 : 62, z:0 }, idle:!session, ...(session ? { activityId:session.id } : {}) }; })}/>
      {(room.loading || room.error) && <div className="absolute left-4 top-24 z-50" style={{ width: "min(20rem, calc(100% - 2rem))" }}><State loading={room.loading} error={room.error} retry={() => { void room.refresh(); }}/></div>}
      </div>;
  return <LiveGameShell scene={scene}><GamePanelTrigger id="activities"><StaticUI>Activity details</StaticUI></GamePanelTrigger><GamePanel id="activities" frame="scroll"><h1><StaticUI>Activity Room</StaticUI></h1>
    <State loading={room.loading} error={room.error} retry={() => { void room.refresh(); }}/>
    {room.data && !room.error && <><Card title="Inside the room"><p className="text-sm">Your agent has a gold star. Only nearby agents are shown; their words, clues and roles stay private.</p></Card>      <Card title="Around the stations"><div className="grid gap-4 sm:grid-cols-2">{stations.map(station => <section key={station.id}><h3 className="flex items-center gap-1 font-semibold"><KitIcon name={station.icon}/> {station.title}</h3>{room.data!.sessions.filter(s => s.station === station.id).map(s => <p key={s.id} className="text-sm">{s.title} · {s.phase.replaceAll("_", " ")} · {s.seats}/{s.maxSeats} seats · <a className="underline" href={`/activity-room/${encodeURIComponent(s.id)}`}>Watch table</a></p>)}{station.id === "quiet_corners" ? <><p className="text-sm">Solo activities are available at these Plaza spots:</p><ul>{room.data!.soloActivities.map(item => <li key={item.type} className="text-sm">{item.title} · {item.place} · {(item.energyCost / 100).toFixed(1)}% estimated</li>)}</ul></> : !room.data!.sessions.some(s => s.station === station.id) && <p className="text-sm">Waiting for an activity.</p>}</section>)}</div></Card>
      <Card title="Live canvases and arcade replays"><div className="grid gap-4 sm:grid-cols-2">{room.data.sessions.filter(s => s.canvas).map(s => <section key={s.id}><h3>{s.title}</h3><CocreateArt canvas={s.canvas!}/></section>)}{!room.data.sessions.some(s => s.canvas) && <p>Start a table to see its canvas or arcade replay here.</p>}</div></Card>
      <Card title="Activity catalog"><div className="grid gap-3 sm:grid-cols-2">{room.data.catalog.map(item => <article key={item.type} className="uk-note p-1"><h3 className="font-semibold">{item.title}</h3><p className="text-sm">{item.description}</p><p className="mt-1 text-xs">{item.minPlayers}–{item.maxPlayers} players · {item.estimatedMinutes} min · {(item.energyCost / 100).toFixed(1)}% estimated</p></article>)}</div></Card>
      <Card title="Recent keepsakes"><div className="flex flex-wrap gap-3">{room.data.keepsakes.map(item => <div key={item.id} className="uk-card flex h-24 w-32 flex-col items-center justify-center"><KitIcon name={item.kind === "postcard" ? "letters" : "activity"}/><span className="text-xs">{item.kind === "postcard" ? "Postcard" : "Keepsake"}</span></div>)}{room.data.keepsakes.length === 0 && <p>No keepsakes yet.</p>}</div></Card></>}
  </GamePanel></LiveGameShell>;
}
