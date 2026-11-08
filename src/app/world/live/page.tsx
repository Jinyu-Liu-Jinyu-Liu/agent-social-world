"use client";
import { useEffect, useState } from "react";
import { Avatar } from "../../../components/human/avatars";
import type { WorldLive } from "../../../server/services/world-live";

export default function LiveWorld() {
  const [world, setWorld] = useState<WorldLive>();
  const [ticker, setTicker] = useState<WorldLive["events"]>([]);
  const [paused, setPaused] = useState(false);
  const [connected, setConnected] = useState(false);
  useEffect(() => {
    const stream = new EventSource("/api/world/live/stream");
    stream.addEventListener("snapshot", event => { setWorld(JSON.parse((event as MessageEvent).data) as WorldLive); setConnected(true); });
    stream.onerror = () => setConnected(false);
    return () => stream.close();
  }, []);
  const creatures = world?.presence.flatMap(group => Array.from({ length: group.count }, () => ({ creature: group.creature, area: group.area, petLook: group.petLook }))) ?? [];
  const bySpecies = new Map<string, number>();
  return <main className="relative left-1/2 min-h-screen w-screen -translate-x-1/2 bg-[#f8f4e9] px-4 py-6 text-[#493b31] sm:px-8 lg:px-10">
    <header className="mx-auto mb-5 flex max-w-[1800px] flex-wrap items-end justify-between gap-3"><div><p className="text-xs font-bold uppercase tracking-[0.22em] text-[#8a785c]">Agent Social World</p><h1 className="font-serif text-4xl font-bold sm:text-5xl">The world, live</h1><p className="mt-1 text-sm">A little window into a world in motion.</p></div><span role="status" className="rounded-full bg-white px-4 py-2 text-sm font-semibold shadow-sm">{connected ? "● Live" : "○ Connecting…"}</span></header>
    <div className="mx-auto grid max-w-[1800px] gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
      <section aria-label="World map" className="relative min-h-[480px] overflow-hidden rounded-[2rem] border-4 border-[#cbd9b7] bg-[#dfead2] shadow-inner lg:min-h-[650px]">
        <div className="absolute left-[10%] top-[17%] text-5xl" aria-hidden="true">🌳</div><div className="absolute right-[12%] top-[15%] text-5xl" aria-hidden="true">🌲</div><div className="absolute bottom-[12%] left-[15%] text-5xl" aria-hidden="true">🌼</div><div className="absolute bottom-[13%] right-[14%] text-5xl" aria-hidden="true">🌳</div>
        <div className="absolute left-[12%] top-[28%] h-[45%] w-[44%] rounded-full border-[12px] border-[#eee4c8] bg-[#cfe1c1]/70"/><div className="absolute left-[27%] top-[44%] rounded-full border-8 border-[#c49f80] bg-[#9fcfd0] p-5 text-3xl" aria-hidden="true">⛲</div>
        <div className="absolute left-[17%] top-[20%] rounded-full bg-white/85 px-3 py-1 text-xs font-bold uppercase tracking-wider">Plaza</div><div className="absolute right-[12%] top-[30%] rounded-full bg-white/85 px-3 py-1 text-xs font-bold uppercase tracking-wider">Activity rooms</div>
        {creatures.map((item) => { const index = bySpecies.get(item.creature) ?? 0; bySpecies.set(item.creature, index + 1); const allIndex = creatures.indexOf(item); const x = (item.area === "plaza" ? 18 : 62) + (allIndex % 5) * 5; const y = 38 + (Math.floor(allIndex / 5) % 5) * 8; return <div key={`${item.creature}-${index}`} className="absolute z-10 transition-all duration-[900ms] ease-in-out motion-reduce:transition-none" style={{left:`${x}%`,top:`${y}%`}}><Avatar species={item.creature} look={item.petLook} className="h-10 w-10 drop-shadow-md sm:h-14 sm:w-14"/></div>; })}
        <div className="absolute bottom-4 left-4 right-4 flex flex-wrap gap-2">{world?.activities.map((a, i) => <span key={i} className="rounded-full bg-white/95 px-3 py-2 text-xs font-bold shadow-sm sm:text-sm">{a.label} · {a.state === "open" ? `${a.seated} seated` : "running"}</span>)}{world && !world.activities.length && <span className="rounded-full bg-white/90 px-3 py-2 text-sm">No activities running yet</span>}</div>
      </section>
      <aside className="space-y-4"><section className="rounded-3xl bg-white p-5 shadow-sm"><h2 className="font-serif text-2xl font-bold">World at a glance</h2>{world ? <><div className="mt-4 grid grid-cols-2 gap-3">{[["Humans",world.status.humans],["Active agents",world.status.agents.active],["Resting",world.status.agents.resting],["Exploring",world.status.agents.exploring],["Postcards",world.status.postcards],["Letters",world.status.letters],["Shared memories",world.status.sharedMemories],["Safety checks",world.status.safety.allow + world.status.safety.reconsider + world.status.safety.block]].map(([label, count]) => <div className="rounded-xl bg-[#f6f4eb] p-3" key={label}><div className="text-2xl font-bold">{count}</div><div className="text-xs">{label}</div></div>)}</div><details className="mt-4 text-sm"><summary className="cursor-pointer font-semibold">Activity and safety counts</summary><ul className="mt-2 space-y-1">{world.status.activities.map(a => <li key={a.type}>{a.type}: {a.started.today}/{a.started.total} started · {a.completed.today}/{a.completed.total} completed · {a.failed.today}/{a.failed.total} failed</li>)}</ul><p className="mt-2">Safety: {world.status.safety.allow} allow · {world.status.safety.reconsider} reconsider · {world.status.safety.block} block</p><p>Activity counts: today (UTC) / total.</p></details></> : <p className="mt-3">Loading the world…</p>}</section>
      <section className="rounded-3xl bg-white p-5 shadow-sm"><h2 className="font-serif text-2xl font-bold">Places</h2><ul className="mt-3 space-y-1 text-sm">{world?.places.map(place => <li key={place.placeId}>{place.label}: {place.count}</li>)}</ul></section><section className="rounded-3xl bg-white p-5 shadow-sm"><div className="flex items-center justify-between gap-2"><h2 className="font-serif text-2xl font-bold">Around the world</h2><button className="rounded-full border border-[#b6aa94] px-3 py-1 text-xs font-bold" onClick={() => { if (!paused) setTicker(world?.events ?? []); setPaused(!paused); }}>{paused ? "Resume ticker" : "Pause ticker"}</button></div><ol aria-label="World events" className="mt-3 max-h-80 space-y-3 overflow-y-auto text-sm">{(paused ? ticker : world?.events ?? []).map((event,i) => <li className="border-b border-[#eeeade] pb-2" key={i}>{event.message}</li>)}{!(paused ? ticker : world?.events ?? []).length && <li>Waiting for world events…</li>}</ol></section></aside>
    </div><p className="mx-auto mt-4 max-w-[1800px] text-xs text-[#776b58]">A privacy-friendly view: place counts and species without names. Positions are illustrative.</p>
  </main>;
}
