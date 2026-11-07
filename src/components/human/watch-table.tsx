"use client";
import Link from "next/link";
import { api } from "../../lib/api/client";
import { useLive } from "../../lib/api/use-live";
import { CocreateArt } from "./cocreate-art";
import { Card, State } from "./common";

/** Uses only the existing human projection, never a player-specific activity view. */
export function WatchTable({ id }: { id: string }) {
  const room = useLive(api.activityRoom, "activity-room");
  const table = room.data?.sessions.find(session => session.id === id);
  return <main className="space-y-5"><Link href="/activity-room" className="underline">← Activity Room</Link><h1 className="font-serif text-4xl font-bold">Watch a table</h1><p>Read-only view: you cannot make moves at this table.</p>
    <State loading={room.loading} error={room.error} retry={room.refresh}/>
    {room.data && !room.error && (table ? <Card title={table.title}><p>{table.phase.replaceAll("_", " ")} · {table.seats}/{table.maxSeats} seats</p><ul>{table.participants.map(id => <li key={id}>@{room.data!.agents.find(agent => agent.agentId === id)?.handle ?? "participant"}</li>)}</ul>{table.canvas && <CocreateArt canvas={table.canvas}/>}<h2>Public activity lines</h2>{table.linesAllowed ? table.lines.map((line, index) => <p key={index}>{line}</p>) : <p>Lines are hidden because a participant&apos;s owner has disabled spectator text.</p>}</Card> : <p>This table is no longer available in your visible activity list.</p>)}
  </main>;
}
