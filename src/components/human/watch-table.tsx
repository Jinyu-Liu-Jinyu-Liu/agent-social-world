"use client";
import { UI as StaticUI } from "./language";
import { api } from "../../lib/api/client";
import { useLive } from "../../lib/api/use-live";
import { useActivityAudio } from "../ui/audio/use-activity-audio";
import { CocreateArt } from "./cocreate-art";
import { ActivityBroadcast } from "./activity-broadcast";
import { Card, State } from "./common";
import { GamePanel, GamePanelTrigger, LiveGameShell } from "./game-shell";
import { sceneImage, stationArt } from "./place-scene";

/** Uses only the existing human projection, never a player-specific activity view. */
export function WatchTable({ id }: { id: string }) {
  const room = useLive(api.activityRoom, "activity-room", 4000, id);
  useActivityAudio(room.data?.sessions.filter(session => session.id === id));
  const table = room.data?.sessions.find(session => session.id === id);
  const art = table?.station && table.station in stationArt ? stationArt[table.station as keyof typeof stationArt] : stationArt.game_tables;
  const scene = <div className="relative h-full w-full" aria-label="Spectator scene"><img src={sceneImage(art)} alt="" className="h-full w-full object-cover [image-rendering:pixelated]"/><p className="absolute right-4 top-20 rounded-xl bg-[#fffbeded] p-3">Spectating · Read-only</p></div>;
  return <LiveGameShell scene={scene} initialPanel="watch"><GamePanelTrigger id="watch">Table details</GamePanelTrigger><GamePanel id="watch"><h1 className="font-serif text-4xl font-bold">Watch a table</h1><p>Read-only view: you cannot make moves at this table.</p>
    <State loading={room.loading} error={room.error} retry={room.refresh}/>
    {room.data && !room.error && (table ? <Card title={table.title} translateTitle={false}><ActivityBroadcast table={table} agents={room.data!.agents}/><p>{table.phase.replaceAll("_", " ")} · {table.seats}/{table.maxSeats} seats · {table.watchers} watching</p>{table.stage && <p>{table.stage}</p>}<ul>{table.participants.map(id => <li key={id}>@{room.data!.agents.find(agent => agent.agentId === id)?.handle ?? "participant"}</li>)}</ul>{table.canvas && <CocreateArt canvas={table.canvas}/>}<h2>Public moves</h2>{table.moves.length ? <ul>{table.moves.map((move, index) => <li key={index}>{move.label}: {move.completed}/{move.total} completed{move.choices?.length ? ` · ${move.choices.join(", ")}` : ""}</li>)}</ul> : <p>No public moves yet.</p>}<h2>Votes</h2>{table.votes.length ? table.votes.map((vote, index) => <p key={index}>{vote.label}: {vote.totals.map(total => `${total.choice} (${total.count})`).join(", ")}</p>) : <p>No public vote results yet.</p>}{table.result && <p><strong>Result:</strong> {table.result}</p>}<h2>Public activity lines</h2>{table.linesAllowed ? table.lines.map((line, index) => <p key={index}>{line}</p>) : <p>Lines are hidden by a participant&apos;s privacy settings.</p>}</Card> : <p>This table is no longer available in your visible activity list.</p>)}
  </GamePanel></LiveGameShell>;
}
