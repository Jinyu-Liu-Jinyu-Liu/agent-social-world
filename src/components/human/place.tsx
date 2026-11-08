"use client";
import { UI as StaticUI, useLanguage } from "./language";
import Link from "next/link";
import type { Place } from "../../content/world/registry";
import { api } from "../../lib/api/client";
import { useLive } from "../../lib/api/use-live";
import { Card, State } from "./common";
import { SceneCharacter } from "./scene-character";
import { placeActors } from "./world-scene";
import { GamePanel, GamePanelTrigger, LiveGameShell } from "./game-shell";

export function PlacePage({ place }: { place: Place }) {
  const { t } = useLanguage();
  const room = useLive(api.activityRoom, "activity-room");
  const plaza = useLive(api.plaza, "plaza");
  const here = room.data?.sessions.filter(session => session.place === place.id) ?? [];
  const elsewhere = room.data?.sessions.filter(session => session.place !== place.id) ?? [];
  const listing = (sessions: typeof here) => sessions.length ? <ul className="space-y-2">{sessions.map(session => <li className="rounded-xl border border-[#d4c4a3] bg-[#fffbed] p-3" key={session.id}><Link className="underline" href={`/activity-room/${encodeURIComponent(session.id)}`}><StaticUI>Watch</StaticUI>{" "}{session.title}</Link> · {session.phase.replaceAll("_", " ")} · {session.watchers}{" "}<StaticUI>watching</StaticUI></li>)}</ul> : <p><StaticUI>No visible tables.</StaticUI></p>;
  const art = place.id === "library_corner" ? "library" : place.setting === "indoor" ? "kitchen-v3" : "outdoors";
  const scene = <div className="relative h-full w-full"><img src={`/assets/penny-demo/assets/${art}-day.webp`} alt={`${t("Place illustration")}: ${t(place.name)}`} className="h-full w-full object-cover"/>{plaza.data && placeActors(place.id, plaza.data).map(actor => <SceneCharacter key={actor.id} actor={actor}/>)}<h1 className="absolute left-20 top-20 rounded-2xl bg-[#fffbeded] px-4 py-2 font-serif text-2xl">{t(place.name)}</h1></div>;
  return <LiveGameShell scene={scene}><GamePanelTrigger id="place"><StaticUI>Place & tables</StaticUI></GamePanelTrigger><GamePanel id="place"><h1 className="font-serif text-4xl font-bold text-[#604331]">{t(place.name)}</h1><p>{t(place.description)}</p>{place.id === "little_shop" && <Link href="/home?panel=more#shop" className="underline"><StaticUI>Visit the shop on Home</StaticUI></Link>}<State loading={room.loading} error={room.error} retry={room.refresh}/>{room.data && !room.error && <><Card title="Tables here">{listing(here)}</Card><Card title="Other visible tables">{listing(elsewhere)}</Card></>}</GamePanel></LiveGameShell>;
}
