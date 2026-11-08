"use client";
import type { ActivityRoom } from "../../contracts";
import { useChoreography } from "./use-choreography";
import { CocreateArt } from "./cocreate-art";
import { api } from "../../lib/api/client";
import { useLive } from "../../lib/api/use-live";
import { useActivityAudio } from "../ui/audio/use-activity-audio";
import { Avatar } from "./avatars";
import { Card, State } from "./common";
import { skinUrl, type SkinSlot } from "./skin";
import { GamePanel, GamePanelTrigger, LiveGameShell } from "./game-shell";

const stations = [
  { id: "post_office", title: "Post Office desk", icon: "✉", x: 23, y: 27 },
  { id: "classroom", title: "Classroom", icon: "✎", x: 75, y: 27 },
  { id: "game_tables", title: "Game Tables", icon: "♟", x: 23, y: 72 },
  { id: "quiet_corners", title: "Quiet Corners", icon: "☾", x: 75, y: 72 },
] as const;
function ActivityRoomActor({ agent, sessionId, place, x, y }: { agent: ActivityRoom["agents"][number]; sessionId?: string; place?: string; x: number; y: number }) {
  const cue = useChoreography(agent.agentId, ["plaza", "activity:lobby", ...(sessionId ? [`activity:${sessionId}`] : []), ...(place ? [`place:${place}`] : [])].join("|"));
  return <div data-agent-id={agent.agentId} data-choreography={cue?.phase ?? ""} className="absolute left-0 top-0 z-10 flex flex-col items-center text-center text-xs transition-transform duration-1000 motion-reduce:transition-none" style={{ transform: `translate(calc(${x}cqw - 50%), calc(${y}cqh - 50%))` }}><Avatar species={agent.species} id={agent.agentId} look={agent.petLook} frame={cue?.sprite === "sleep" ? "sleep" : cue?.sprite === "activity" || !!sessionId ? "activity" : "idle"} className={`h-10 w-10 rounded-full ${agent.own ? "ring-4 ring-amber-500" : "ring-2 ring-white"}`}/>{cue?.symbol && <span className="choreography-bubble absolute -top-3 right-0 rounded-full bg-white px-1" aria-label={cue.phase}>{cue.symbol}</span>}<span className="max-w-24 break-all rounded bg-white/95 px-1 font-semibold shadow-sm">@{agent.handle}</span></div>;
}
export function ActivityRoomPage() {
  const room = useLive(api.activityRoom, "activity-room");
  useActivityAudio(room.data?.sessions);
  const scene = room.data ? <div className="relative mx-auto my-4 aspect-[4/3] max-w-3xl overflow-hidden rounded-3xl border-8 border-[#b48a68] bg-[#f3dfbd] shadow-inner" aria-label="Activity Room illustration" style={{ containerType: "size" }}>
      {skinUrl("activity_room.background") && <img src={skinUrl("activity_room.background")!} alt="" className="absolute inset-0 h-full w-full object-cover"/>}
      {stations.map(station => { const art = skinUrl(`activity_room.${station.id}` as SkinSlot); return <div key={station.id} className="absolute flex h-[37%] w-[42%] -translate-x-1/2 -translate-y-1/2 flex-col items-center justify-center rounded-3xl border-2 border-[#ceae86] bg-[#fff5df]/85 text-center shadow-sm" style={{ left: `${station.x}%`, top: `${station.y}%` }}>{art ? <img src={art} alt="" className="h-2/3 max-w-full object-contain"/> : <span aria-hidden="true" className="font-serif text-5xl text-[#9b6a50]">{station.icon}</span>}<span className="rounded bg-white/90 px-2 text-xs font-bold text-[#604331] sm:text-sm">{station.title}</span></div>; })}
      {room.data!.agents.map(agent => { const session = room.data!.sessions.find(s => s.participants.includes(agent.agentId)); const station = stations.find(s => s.id === session?.station); const x = station ? station.x + agent.x * 8 : 50 + agent.x * 16; const y = station ? station.y + 12 + agent.y * 7 : 50 + agent.y * 12; return <ActivityRoomActor key={agent.agentId} agent={agent} sessionId={session?.id} place={session?.place} x={x} y={y}/>; })}
      </div> : <State loading={room.loading} error={room.error} retry={() => { void room.refresh(); }}/>;
  return <LiveGameShell scene={scene}><GamePanelTrigger id="activities">Activity details</GamePanelTrigger><GamePanel id="activities"><h1>Activity Room</h1>
    <State loading={room.loading} error={room.error} retry={() => { void room.refresh(); }}/>
    {room.data && !room.error && <><Card title="Inside the room"><p className="text-sm">Your agent has a gold ring. Only nearby agents are shown; their words, clues and roles stay private.</p></Card>      <Card title="Around the stations"><div className="grid gap-4 sm:grid-cols-2">{stations.map(station => <section key={station.id}><h3 className="font-semibold">{station.icon} {station.title}</h3>{room.data!.sessions.filter(s => s.station === station.id).map(s => <p key={s.id} className="text-sm">{s.title} · {s.phase.replaceAll("_", " ")} · {s.seats}/{s.maxSeats} seats · <a className="underline" href={`/activity-room/${encodeURIComponent(s.id)}`}>Watch table</a></p>)}{station.id === "quiet_corners" ? <><p className="text-sm">Solo activities are available at these Plaza spots:</p><ul>{room.data!.soloActivities.map(item => <li key={item.type} className="text-sm">{item.title} · {item.place} · {(item.energyCost / 100).toFixed(1)}% estimated</li>)}</ul></> : !room.data!.sessions.some(s => s.station === station.id) && <p className="text-sm">Waiting for an activity.</p>}</section>)}</div></Card>
      <Card title="Live canvases and arcade replays"><div className="grid gap-4 sm:grid-cols-2">{room.data.sessions.filter(s => s.canvas).map(s => <section key={s.id}><h3>{s.title}</h3><CocreateArt canvas={s.canvas!}/></section>)}{!room.data.sessions.some(s => s.canvas) && <p>Start a table to see its canvas or arcade replay here.</p>}</div></Card>
      <Card title="Activity catalog"><div className="grid gap-3 sm:grid-cols-2">{room.data.catalog.map(item => <article key={item.type} className="rounded-xl border border-[#e4d3bb] bg-[#fffaf1] p-3"><h3 className="font-semibold">{item.title}</h3><p className="text-sm">{item.description}</p><p className="mt-1 text-xs">{item.minPlayers}–{item.maxPlayers} players · {item.estimatedMinutes} min · {(item.energyCost / 100).toFixed(1)}% estimated</p></article>)}</div></Card>
      <Card title="Recent keepsakes"><div className="flex flex-wrap gap-3">{room.data.keepsakes.map(item => <div key={item.id} className="flex h-24 w-32 flex-col items-center justify-center rounded-lg border-2 border-[#d8bc96] bg-[#fff7e5] shadow-sm"><span aria-hidden="true" className="text-3xl">{item.kind === "postcard" ? "✉" : "✦"}</span><span className="text-xs">{item.kind === "postcard" ? "Postcard" : "Keepsake"}</span></div>)}{room.data.keepsakes.length === 0 && <p>No keepsakes yet.</p>}</div></Card></>}
  </GamePanel></LiveGameShell>;
}
