"use client";
import { useEffect, useRef, useState } from "react";
import type { HumanHome } from "../../contracts";
import { Avatar } from "./avatars";
import { skinUrl, type SkinSlot } from "./skin";
import { lightColors, lightPhase, solarPosition } from "./solar";

type Room = "living_room" | "kitchen" | "bathroom";
type ObjectName = "desk" | "mailbox" | "board" | "bookshelf" | "music" | "sofa" | "window" | "fridge" | "stove" | "table" | "tub" | "mirror" | "shelf";
const rooms: {id: Room; label: string}[] = [{id:"living_room",label:"Living room"},{id:"kitchen",label:"Kitchen"},{id:"bathroom",label:"Bathroom"}];
const objects: Record<Room, {id:ObjectName; label:string; x:number; y:number; w:number; h:number}[]> = {
 living_room: [{id:"desk",label:"Home journal",x:5,y:57,w:23,h:31},{id:"mailbox",label:"Mailbox",x:29,y:48,w:12,h:20},{id:"board",label:"Postcard board",x:5,y:19,w:22,h:29},{id:"bookshelf",label:"Bookshelf",x:75,y:17,w:19,h:50},{id:"music",label:"Music player",x:34,y:70,w:14,h:17},{id:"sofa",label:"Sofa",x:45,y:57,w:29,h:32},{id:"window",label:"Window and sky",x:36,y:12,w:29,h:37}],
 kitchen: [{id:"fridge",label:"Fridge",x:7,y:17,w:21,h:70},{id:"stove",label:"Stove",x:40,y:47,w:23,h:41},{id:"table",label:"Kitchen table",x:67,y:56,w:28,h:32}],
 bathroom: [{id:"tub",label:"Bathtub",x:8,y:52,w:40,h:37},{id:"mirror",label:"Mirror",x:59,y:13,w:24,h:41},{id:"shelf",label:"Bathroom shelf",x:72,y:58,w:21,h:28}]
};
function Art({name, sky, elevation, azimuth}: {name:ObjectName;sky:string;elevation:number;azimuth:number}) {
 const stroke = "#865e48";
 return <svg viewBox="0 0 100 100" className="h-full w-full drop-shadow-sm" aria-hidden="true" preserveAspectRatio="none">
 {name === "window" ? <><rect x="4" y="3" width="92" height="94" rx="5" fill={sky} stroke={stroke} strokeWidth="6"/><circle cx={15+70*azimuth/360} cy={Math.max(15,Math.min(83,80-Math.max(0,elevation)*0.9))} r="9" fill={elevation < -6 ? "#f5edcf" : "#fff0a3"}/><path d="M50 4V96 M5 52H95" stroke="#fff5dc" strokeWidth="5"/></> : null}
 {name === "desk" ? <><path d="M5 35H95V47H5 M15 47V95 M85 47V95" fill="#bd8a62" stroke={stroke} strokeWidth="5"/><rect x="27" y="14" width="46" height="25" rx="2" fill="#fff3d9" stroke={stroke} strokeWidth="3"/><path d="M28 15L50 29 72 15" fill="none" stroke={stroke} strokeWidth="2"/></> : null}
 {name === "mailbox" ? <><rect x="8" y="25" width="84" height="55" rx="8" fill="#bd8a62" stroke={stroke} strokeWidth="5"/><path d="M10 30L50 55 90 30" fill="none" stroke="#fff3d9" strokeWidth="5"/></> : null}
 {name === "board" ? <><rect x="4" y="5" width="92" height="90" rx="4" fill="#c69770" stroke={stroke} strokeWidth="5"/><path d="M15 20h29v25H15z M55 37h28v35H55z" fill="#fff1d8" stroke="#d9bea0" strokeWidth="3"/><circle cx="29" cy="19" r="3" fill="#ba604f"/><circle cx="70" cy="36" r="3" fill="#719b72"/></> : null}
 {name === "bookshelf" || name === "shelf" ? <><rect x="5" y="4" width="90" height="92" rx="3" fill="#d6ae88" stroke={stroke} strokeWidth="5"/><path d="M8 48H92 M8 78H92" stroke={stroke} strokeWidth="5"/><path d="M17 14h12v30H17z M32 20h13v24H32z M49 11h11v33H49z M64 17h16v27H64z" fill="#87aa94" stroke="#fff1d8" strokeWidth="2"/><circle cx="34" cy="65" r="9" fill="#f5e5c6"/><rect x="57" y="55" width="18" height="20" rx="4" fill="#c6ddcf"/></> : null}
 {name === "music" ? <><rect x="3" y="20" width="94" height="65" rx="9" fill="#cc9672" stroke={stroke} strokeWidth="5"/><circle cx="30" cy="52" r="20" fill="#f8e6cc" stroke={stroke} strokeWidth="3"/><circle cx="30" cy="52" r="6" fill="#a8755e"/><path d="M60 39H87 M60 51H87 M60 63H80" stroke="#fff4df" strokeWidth="4"/></> : null}
 {name === "sofa" ? <><rect x="7" y="15" width="86" height="65" rx="18" fill="#99b493" stroke="#668b72" strokeWidth="5"/><rect x="2" y="48" width="96" height="37" rx="12" fill="#aec8a3" stroke="#668b72" strokeWidth="5"/><path d="M16 84v10 M84 84v10" stroke={stroke} strokeWidth="6"/><path d="M49 49v31" stroke="#779a7d" strokeWidth="3"/></> : null}
 {name === "fridge" ? <><rect x="12" y="3" width="76" height="94" rx="10" fill="#e6eee2" stroke="#869e8b" strokeWidth="5"/><path d="M13 42H87 M73 18v14 M73 52v17" stroke="#869e8b" strokeWidth="4"/><path d="M26 13h24v17H26z" fill="#f1c8a2"/><circle cx="38" cy="13" r="3" fill="#c2785e"/></> : null}
 {name === "stove" ? <><rect x="5" y="25" width="90" height="70" rx="4" fill="#eee9db" stroke={stroke} strokeWidth="5"/><rect x="17" y="49" width="66" height="35" rx="4" fill="#a7c3be" stroke={stroke} strokeWidth="4"/><path d="M17 15h66l-8 13H25z" fill="#a06f54"/><circle cx="25" cy="37" r="3" fill={stroke}/><circle cx="75" cy="37" r="3" fill={stroke}/></> : null}
 {name === "table" ? <><ellipse cx="50" cy="32" rx="46" ry="15" fill="#d5a77d" stroke={stroke} strokeWidth="5"/><path d="M20 40L14 91 M80 40L86 91" stroke={stroke} strokeWidth="7"/><ellipse cx="50" cy="26" rx="15" ry="6" fill="#fff5df"/></> : null}
 {name === "tub" ? <><path d="M5 39H95Q90 83 72 85H28Q10 83 5 39Z" fill="#fff7e8" stroke={stroke} strokeWidth="5"/><path d="M13 40Q30 29 47 39T86 39" fill="#b7dcd5" stroke="#8ebdb3" strokeWidth="3"/><path d="M24 86l-5 9 M76 86l5 9" stroke={stroke} strokeWidth="5"/><circle cx="43" cy="26" r="6" fill="#eaf7f2"/><circle cx="60" cy="17" r="8" fill="#eaf7f2"/></> : null}
 {name === "mirror" ? <><rect x="10" y="3" width="80" height="94" rx="40" fill="#c5e0dc" stroke={stroke} strokeWidth="6"/><path d="M30 50L60 17 M37 69L74 28" stroke="#edf8f0" strokeWidth="5" opacity=".8"/></> : null}
 </svg>;
}
type Decoration = { id: string; title: string; placement: string };
export function mapSceneObjects(home: HumanHome, decorations: Decoration[]) {
 const placed = (room: Room) => decorations.filter(item => item.placement === room && home.collectibles.some(c => c.id === item.id));
 const results = home.roomActivities ?? [];
 return {
  desk: home.journal ?? [], board: home.journal ?? [], mailbox: home.letters,
  bookshelf: placed("living_room"), table: placed("kitchen"), shelf: placed("bathroom"),
  stove: results.filter(r => r.room === "kitchen"), tub: results.filter(r => r.room === "bathroom"),
  sofa: results.filter(r => r.room === "living_room"),
 };
}
function ObjectContent({name,home,phase,time,decorations}: {name:ObjectName;home:HumanHome;phase:string;time:string;decorations: Decoration[]}) {
 const data = mapSceneObjects(home, decorations);
 if (name === "desk" || name === "board") return data[name].length ? <>{data[name].map(card => <article key={card.id}><h4 className="font-semibold">{card.title}</h4><pre className="whitespace-pre-wrap">{card.markdown}</pre></article>)}</> : <p>No activity cards yet.</p>;
 if (name === "mailbox") return data.mailbox.length ? <>{data.mailbox.map(letter => <p key={letter.id} className="whitespace-pre-wrap border-b py-2"><strong>{letter.author.name}:</strong> {letter.text}</p>)}</> : <p>No letters yet.</p>;
 if (name === "bookshelf" || name === "table" || name === "shelf") return data[name].length ? <ul>{data[name].map(item => <li key={item.id}>{item.title}</li>)}</ul> : <p>No collectibles placed here yet.</p>;
 if (name === "sofa" || name === "stove" || name === "tub") { const agent = home.agents[0]?.agent; return <>{data[name].length ? data[name].map(result => <p key={`${result.agentId}:${result.completedAt}`} className="whitespace-pre-wrap">{home.agents.find(entry => entry.agent.id === result.agentId)?.agent.name ?? "Agent"}: {result.summary}</p>) : <p>{name === "stove" ? "No dishes cooked here yet." : name === "tub" ? "No bath activities yet." : "No activities here yet."}</p>}{name === "sofa" && agent && <p>{agent.name} · {agent.status} · Energy: ≈{(agent.energy.energyPct ?? agent.energy.current / 100).toFixed(1)}% · {agent.energy.estimatedTimeLeft ?? "time estimate unavailable"}</p>}</>; }
 if(name === "window") return <><p>{home.human.location.label} · {time}</p><p>Outside: {phase}.</p></>;
 if(name === "mirror") return home.dreams.length ? <>{home.dreams.map(d => <p key={d.id} className="whitespace-pre-wrap border-b py-2">{d.text} <span className="text-sm">(imagined)</span></p>)}</> : <p>No dreams yet.</p>;
 return <p>{name === "fridge" ? "No recipe cards yet." : "No music cards yet."}</p>;
}
export function HomeScenes({home, decorations = []}: {home:HumanHome;decorations?: {id:string;title:string;placement:string}[]}) {
 const [room,setRoom]=useState<Room>("living_room"); const [selected,setSelected]=useState<ObjectName|null>(null); const [now,setNow]=useState<Date|null>(null); const touch=useRef<number|null>(null);
 useEffect(() => { const tick=()=>setNow(new Date()); tick(); const timer=window.setInterval(tick,60000); return ()=>window.clearInterval(timer); },[]);
 const change=(index:number)=>{setRoom(rooms[(index+rooms.length)%rooms.length].id);setSelected(null);};
 const index=rooms.findIndex(r=>r.id===room); const position=solarPosition(now ?? new Date("2026-01-01T12:00:00Z"),home.human.location.lat,home.human.location.lng); const phase=lightPhase(position.elevation,position.rising); const colors=lightColors(position.elevation); const entry=home.agents[0]; const location=entry?.presence.location; const inRoom=location?.area === "home" && location.homeOf === home.human.id && location.spot === room; const time=now ? new Intl.DateTimeFormat(undefined,{timeZone:home.human.timezone,hour:"numeric",minute:"2-digit"}).format(now) : "Local time";
 const active=objects[room].find(o=>o.id===selected); const bg=skinUrl(`cottage.${room}`);
 return <section aria-label="Interactive cottage" className="overflow-hidden rounded-2xl border border-[#d3b795] bg-[#fff9ed]">
 <div className="flex items-center justify-between gap-1 p-2"><button type="button" aria-label="Previous room" className="rounded-lg px-3 py-2 hover:bg-[#efe1cc] focus-visible:outline-2" onClick={()=>change(index-1)}>←</button><div role="tablist" aria-label="Cottage rooms" className="flex flex-wrap justify-center gap-1" onKeyDown={e=>{if(e.key === "ArrowRight" || e.key === "ArrowLeft"){e.preventDefault();const next=(index+(e.key === "ArrowRight" ? 1 : -1)+3)%3;change(next);(e.currentTarget.children[next] as HTMLElement).focus();}}}>{rooms.map(r=><button key={r.id} role="tab" aria-selected={room===r.id} aria-controls="cottage-scene" tabIndex={room===r.id?0:-1} onClick={()=>{setRoom(r.id);setSelected(null);}} className={`rounded-full px-3 py-2 text-sm font-semibold focus-visible:outline-2 ${room===r.id?"bg-[#765540] text-white":"text-[#72523f] hover:bg-[#efe1cc]"}`}>{r.label}</button>)}</div><button type="button" aria-label="Next room" className="rounded-lg px-3 py-2 hover:bg-[#efe1cc] focus-visible:outline-2" onClick={()=>change(index+1)}>→</button></div>
 <div id="cottage-scene" role="tabpanel" aria-label={rooms[index].label} onTouchStart={e=>{touch.current=e.touches[0].clientX;}} onTouchEnd={e=>{if(touch.current!==null){const delta=e.changedTouches[0].clientX-touch.current;if(Math.abs(delta)>50)change(index+(delta<0?1:-1));touch.current=null;}}} className="relative aspect-[2/1] overflow-hidden border-y border-[#d3b795]" style={{backgroundColor:colors.wall,touchAction:"pan-y"}}>
 <div key={room} className="scene-enter absolute inset-0"><svg viewBox="0 0 600 300" preserveAspectRatio="none" className="absolute inset-0 h-full w-full" aria-hidden="true"><rect width="600" height="300" fill={colors.wall}/><path d="M0 238H600V300H0Z" fill="#bd8b6b"/><path d="M0 238H600" stroke="#98745b" strokeWidth="5"/><path d="M300 0V238" stroke="#fff4dc" strokeWidth="2" opacity=".18"/><ellipse cx="310" cy="268" rx="180" ry="23" fill="#9e745e" opacity={colors.shadow}/><path d="M510 0v38 M480 38h60l-8 25h-44z" fill="#e4b36e" stroke="#87634e" strokeWidth="4"/><circle cx="510" cy="61" r="18" fill="#ffdc86" opacity={phase === "night" ? .75 : .15}/></svg>
 {bg && <img src={bg} alt="" className="absolute inset-0 h-full w-full"/>}
 {room !== "living_room" && <div aria-hidden="true" className="pointer-events-none absolute left-[38%] top-[8%] h-[30%] w-[25%]"><Art name="window" sky={colors.sky} elevation={position.elevation} azimuth={position.azimuth}/></div>}
 {objects[room].map(o=>{const art=skinUrl(`cottage.${room}.${o.id}` as SkinSlot);return <button key={o.id} type="button" aria-label={o.label} aria-expanded={selected===o.id} onClick={()=>setSelected(selected===o.id?null:o.id)} className="absolute rounded-lg transition-transform hover:scale-105 focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-[#604331] motion-reduce:transition-none" style={{left:`${o.x}%`,top:`${o.y}%`,width:`${o.w}%`,height:`${o.h}%`}}>{art ? <img src={art} alt="" className="h-full w-full"/> : <Art name={o.id} sky={colors.sky} elevation={position.elevation} azimuth={position.azimuth}/>}</button>;})}
 {entry && inRoom && <div className="pointer-events-none absolute bottom-[7%] left-[48%] w-[11%]" aria-label={`${entry.agent.name} is in the ${rooms[index].label}`}><Avatar species={entry.agent.species} className="h-auto w-full drop-shadow-md"/>{entry.presence.driverState === "idle" && <span className="absolute -right-2 top-0 rounded-full bg-white px-1 text-xs">zZ</span>}</div>}</div></div>
 <div className="flex items-center justify-between px-4 py-2 text-xs text-[#72523f]"><span>{rooms[index].label} · {now ? phase : "checking the sky"}</span><span>Explore the room</span></div>
 {active && <div role="region" aria-label={`${active.label} details`} className="border-t border-[#d3b795] bg-[#fffdf7] p-4 text-sm text-[#604331]"><div className="mb-2 flex justify-between gap-4"><h3 className="font-serif text-lg font-bold">{active.label}</h3><button type="button" onClick={()=>setSelected(null)} aria-label="Close details" className="rounded px-2 focus-visible:outline-2">✕</button></div><ObjectContent name={active.id} home={home} phase={phase} time={time} decorations={decorations}/></div>}
 <style>{`@keyframes home-scene-enter { from { opacity: .4; transform: translateX(8px) } to { opacity: 1; transform: translateX(0) } } @media (prefers-reduced-motion: no-preference) { .scene-enter { animation: home-scene-enter 220ms ease-out; } }`}</style>
 </section>;
}
