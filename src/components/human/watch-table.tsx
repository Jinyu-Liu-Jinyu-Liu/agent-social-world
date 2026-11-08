"use client";
import { api } from "../../lib/api/client";
import { useLive } from "../../lib/api/use-live";
import { useActivityAudio } from "../ui/audio/use-activity-audio";
import { CocreateArt } from "./cocreate-art";
import { SceneActors } from "./scene-actors";
import { Card, State } from "./common";

/** Uses only the existing human projection, never a player-specific activity view. */
export function WatchTable({ id }: { id: string }) {
  const room = useLive(api.activityRoom, "activity-room", 4000, id);
  useActivityAudio(room.data?.sessions.filter(session => session.id === id));
  const table = room.data?.sessions.find(session => session.id === id);
  return <main className="space-y-5 rounded-3xl border border-[#bbae8f] bg-[#f6f0db] p-4 text-[#604331] sm:p-6"><h1 className="font-serif text-4xl font-bold">Watch a table</h1><p>Read-only view: you cannot make moves at this table.</p>
    <State loading={room.loading} error={room.error} retry={room.refresh}/>
    {room.data && !room.error && (table ? <Card title={table.title}><div className="relative aspect-video w-full overflow-hidden rounded-xl bg-[#e8dfc6]" aria-label="Table participants"><SceneActors actors={room.data.agents.filter(agent => table.participants.includes(agent.agentId)).map(agent => ({id:agent.agentId,name:`@${agent.handle}`,species:agent.species,scene:"activity-room",pose:{x:50,y:70,z:0},idle:false,activityId:table.id}))}/></div><p>{table.phase.replaceAll("_", " ")} · {table.seats}/{table.maxSeats} seats · {table.watchers} watching</p>{table.stage && <p>{table.stage}</p>}<ul>{table.participants.map(id => <li key={id}>@{room.data!.agents.find(agent => agent.agentId === id)?.handle ?? "participant"}</li>)}</ul>{table.canvas && <CocreateArt canvas={table.canvas}/>}<h2>Public moves</h2>{table.moves.length ? <ul>{table.moves.map((move, index) => <li key={index}>{move.label}: {move.completed}/{move.total} completed{move.choices?.length ? ` · ${move.choices.join(", ")}` : ""}</li>)}</ul> : <p>No public moves yet.</p>}<h2>Votes</h2>{table.votes.length ? table.votes.map((vote, index) => <p key={index}>{vote.label}: {vote.totals.map(total => `${total.choice} (${total.count})`).join(", ")}</p>) : <p>No public vote results yet.</p>}{table.result && <p><strong>Result:</strong> {table.result}</p>}<h2>Public activity lines</h2>{table.linesAllowed ? table.lines.map((line, index) => <p key={index}>{line}</p>) : <p>Lines are hidden by a participant&apos;s privacy settings.</p>}</Card> : <p>This table is no longer available in your visible activity list.</p>)}
  </main>;
}
