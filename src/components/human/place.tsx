"use client";
import Link from "next/link";
import type { Place } from "../../content/world/registry";
import { api } from "../../lib/api/client";
import { useLive } from "../../lib/api/use-live";
import { Card, State } from "./common";
import { SceneCharacter } from "./scene-character";
import { PENNY_ART, placeActors } from "./world-scene";

export function PlacePage({ place }: { place: Place }) {
  const room = useLive(api.activityRoom, "activity-room");
  const plaza = useLive(api.plaza, "plaza");
  const here = room.data?.sessions.filter(session => session.place === place.id) ?? [];
  const elsewhere = room.data?.sessions.filter(session => session.place !== place.id) ?? [];
  const listing = (sessions: typeof here) => sessions.length ? <ul className="space-y-2">{sessions.map(session => <li className="rounded-xl border border-[#d4c4a3] bg-[#fffbed] p-3" key={session.id}><Link className="underline" href={`/activity-room/${encodeURIComponent(session.id)}`}>Watch {session.title}</Link> · {session.phase.replaceAll("_", " ")} · {session.watchers} watching</li>)}</ul> : <p>No visible tables.</p>;
  return <main className="space-y-5 rounded-3xl border border-[#bbae8f] bg-[#f6f0db] p-4 text-[#604331] sm:p-6"><Link href="/plaza" className="font-semibold underline">← Plaza</Link><h1 className="font-serif text-4xl font-bold text-[#604331]">{place.name}</h1><p>{place.description}</p>{plaza.data && <div aria-label="Visible agents at this place" className="relative aspect-[3/2] overflow-hidden rounded-xl border border-[#bbae8f]"><img src={`${PENNY_ART}${place.id === "library_corner" ? "library" : ["workshop", "arcade"].includes(place.id) ? "kitchen-v3" : "outdoors"}-day.webp`} alt="" className="absolute inset-0 h-full w-full"/>{placeActors(place.id, plaza.data).map(actor => <SceneCharacter key={actor.id} actor={actor}/>)}</div>}<State loading={room.loading} error={room.error} retry={room.refresh}/>{room.data && !room.error && <><Card title="Tables here">{listing(here)}</Card><Card title="Other visible tables">{listing(elsewhere)}</Card></>}</main>;
}
