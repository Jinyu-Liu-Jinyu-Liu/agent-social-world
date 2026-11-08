"use client";
import Link from "next/link";
import type { Place } from "../../content/world/registry";
import { api } from "../../lib/api/client";
import { useLive } from "../../lib/api/use-live";
import { Card, State } from "./common";
import { SceneCharacter } from "./scene-character";
import { placeActors } from "./world-scene";
import { GamePanel, GamePanelTrigger, GameShell } from "./game-shell";
import { ActivityRoomArt, PlaceArt, placeArt } from "./place-scene";

export function PlacePage({ place }: { place: Place }) {
  const room = useLive(api.activityRoom, "activity-room");
  const plaza = useLive(api.plaza, "plaza");
  const home = useLive(api.home, "home");
  const here = room.data?.sessions.filter(session => session.place === place.id) ?? [];
  const elsewhere = room.data?.sessions.filter(session => session.place !== place.id) ?? [];
  const listing = (sessions: typeof here) => sessions.length ? <ul className="space-y-2">{sessions.map(session => <li className="rounded-xl border border-[#d4c4a3] bg-[#fffbed] p-3" key={session.id}><Link className="underline" href={`/activity-room/${encodeURIComponent(session.id)}`}>Watch {session.title}</Link> · {session.phase.replaceAll("_", " ")} · {session.watchers} watching</li>)}</ul> : <p>No visible tables.</p>;
  const scene = <div className="relative h-full w-full">{place.id === "activity_room" && <ActivityRoomArt/>}{place.id in placeArt && <PlaceArt id={place.id as keyof typeof placeArt} outdoor={place.setting === "outdoor"} home={home.data ?? undefined}/>} {plaza.data && placeActors(place.id, plaza.data).map(actor => <SceneCharacter key={actor.id} actor={actor}/>)}<h1 className="absolute left-20 top-20 rounded-2xl bg-[#fffbeded] px-4 py-2 font-serif text-2xl">{place.name}</h1></div>;
  return <GameShell home={home.data ?? undefined} scene={scene}><GamePanelTrigger id="place">Place & tables</GamePanelTrigger><GamePanel id="place"><h1 className="font-serif text-4xl font-bold text-[#604331]">{place.name}</h1><p>{place.description}</p>{place.id === "little_shop" && <Link href="/home?panel=more#shop" className="underline">Visit the shop on Home</Link>}<State loading={room.loading} error={room.error} retry={room.refresh}/>{room.data && !room.error && <><Card title="Tables here">{listing(here)}</Card><Card title="Other visible tables">{listing(elsewhere)}</Card></>}</GamePanel></GameShell>;
}
