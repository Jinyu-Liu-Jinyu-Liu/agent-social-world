"use client";
import Link from "next/link";
import type { Place } from "../../content/world/registry";
import { api } from "../../lib/api/client";
import { useLive } from "../../lib/api/use-live";
import { Card, State } from "./common";

export function PlacePage({ place }: { place: Place }) {
  const room = useLive(api.activityRoom, "activity-room");
  const here = room.data?.sessions.filter(session => session.place === place.id) ?? [];
  const elsewhere = room.data?.sessions.filter(session => session.place !== place.id) ?? [];
  const listing = (sessions: typeof here) => sessions.length ? <ul>{sessions.map(session => <li key={session.id}><Link className="underline" href={`/activity-room/${encodeURIComponent(session.id)}`}>Watch {session.title}</Link> · {session.phase.replaceAll("_", " ")} · {session.watchers} watching</li>)}</ul> : <p>No visible tables.</p>;
  return <main className="space-y-5"><Link href="/plaza" className="underline">← Plaza</Link><h1 className="font-serif text-4xl font-bold">{place.name}</h1><p>{place.description}</p><State loading={room.loading} error={room.error} retry={room.refresh}/>{room.data && !room.error && <><Card title="Tables here">{listing(here)}</Card><Card title="Other visible tables">{listing(elsewhere)}</Card></>}</main>;
}
