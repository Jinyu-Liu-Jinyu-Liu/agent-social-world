"use client";
import { useGameAudio } from "../ui/audio/provider";
import { useEffect, useState } from "react";
import type { HumanHome } from "../../contracts";
import { SceneCharacter } from "./scene-character";
import { ThoughtDetail, type Thought } from "./home-thoughts";
import { isActive } from "./pets";
import { HomeRoom, homeActors, PENNY_ART, roomArt, supports, thoughtfulFinds } from "./world-scene";
import { UI, useLanguage } from "./language";
import { WeatherEffects, useWeather } from "./weather-effects";
import { lightColors, lightPhase, solarPosition } from "./solar";
import { sceneImage } from "./place-scene";
import { useGamePanels } from "./game-shell";

type Room = HomeRoom;
type ObjectName = "closet" | "desk" | "mailbox" | "board" | "bookshelf" | "music" | "sofa" | "window" | "fridge" | "stove" | "table" | "tub" | "mirror" | "shelf";
const collectionLabels: Partial<Record<ObjectName,string>> = {fridge:"Open recipes",stove:"View cooking",table:"View kitchen keepsakes",tub:"View bathing",mirror:"View dreams",shelf:"View bathroom keepsakes"};
const rooms: {id: Room; label: string}[] = [{id:"living_room",label:"Living room"},{id:"kitchen",label:"Kitchen"},{id:"bathroom",label:"Bathroom"}];
// Hit areas follow the existing furniture in Penny's art; semantic collections keep their API wiring.
const objects: Record<Room, {id:ObjectName; label:string; x:number; y:number; w:number; h:number}[]> = {
 living_room: [{id:"desk",label:"Home journal",x:38,y:49,w:24,h:13},{id:"mailbox",label:"Mailbox",x:10,y:25,w:7,h:15},{id:"board",label:"Postcard board",x:44,y:10,w:14,h:19},{id:"closet",label:"Wardrobe",x:67.955801,y:6.906077,w:19.889503,h:44.198895},{id:"music",label:"Music player",x:90.14733,y:18.78453,w:8.01105,h:32.596685},{id:"sofa",label:"Sofa",x:32,y:29,w:35,h:21},{id:"window",label:"Window and sky",x:16,y:6,w:14,h:34}],
 kitchen: [{id:"fridge",label:"Fridge",x:4,y:35,w:25,h:12},{id:"stove",label:"Stove",x:48,y:64,w:13,h:8},{id:"table",label:"Kitchen table",x:30,y:75,w:47,h:11}],
 bathroom: [{id:"tub",label:"Bathtub",x:73,y:52,w:12,h:21},{id:"mirror",label:"Mirror",x:45,y:11,w:20,h:23},{id:"shelf",label:"Bathroom shelf",x:35,y:49,w:35,h:26}]
};
type Decoration = { id: string; title: string; placement: string };
export function mapSceneObjects(home: HumanHome, decorations: Decoration[]) {
 const placed = (room: Room) => decorations.filter(item => item.placement === room && (home.collectibles.some(c => c.id === item.id) || home.inventoryDecorations?.some(c => c.id === item.id && c.placement === room)));
 const results = home.roomActivities ?? [];
 return {
  desk: home.journal ?? [], board: home.journal ?? [], mailbox: home.letters,
  bookshelf: placed("living_room"), table: placed("kitchen"), shelf: placed("bathroom"),
  stove: results.filter(r => r.room === "kitchen"), tub: results.filter(r => r.room === "bathroom"),
  sofa: results.filter(r => r.room === "living_room"),
 };
}
function ObjectContent({name,home,phase,time,weather,decorations}: {name:ObjectName;home:HumanHome;phase:string;time:string;weather:string;decorations: Decoration[]}) {
 const { t } = useLanguage();
 const data = mapSceneObjects(home, decorations);
 if (name === "desk" || name === "board") return data[name].length ? <>{data[name].map(card => <article key={card.id}><h4 className="font-semibold">{card.title}</h4><pre className="whitespace-pre-wrap">{card.markdown}</pre></article>)}</> : <p><UI>No activity cards yet.</UI></p>;
 if (name === "mailbox") return data.mailbox.length ? <>{data.mailbox.map(letter => <p key={letter.id} className="whitespace-pre-wrap border-b py-2"><strong>{letter.author.name}:</strong> {letter.text}</p>)}</> : <p><UI>No letters yet.</UI></p>;
 if (name === "bookshelf" || name === "table" || name === "shelf") return data[name].length ? <ul>{data[name].map(item => <li key={item.id}>{item.title}</li>)}</ul> : <p><UI>No collectibles placed here yet.</UI></p>;
 if (name === "sofa" || name === "stove" || name === "tub") { const agent = home.agents.find(e => isActive(home, e.agent.id))?.agent; return <>{data[name].length ? data[name].map(result => <p key={`${result.agentId}:${result.completedAt}`} className="whitespace-pre-wrap">{home.agents.find(entry => entry.agent.id === result.agentId)?.agent.name ?? "Agent"}: {result.summary}</p>) : <p>{t(name === "stove" ? "No dishes cooked here yet." : name === "tub" ? "No bath activities yet." : "No activities here yet.")}</p>}{name === "sofa" && agent && <p>{agent.name} · {agent.status} · Energy: ≈{(agent.energy.energyPct ?? agent.energy.current / 100).toFixed(1)}% · {agent.energy.estimatedTimeLeft ?? "time estimate unavailable"}</p>}</>; }
 if(name === "window") return <><p>{home.human.location.label} · {time}</p><p>Outside: {phase} · {weather}.</p><p>Weather data by <a href="https://open-meteo.com/" className="underline">Open-Meteo.com</a></p></>;
 if(name === "mirror") return home.dreams.length ? <>{home.dreams.map(d => <p key={d.id} className="whitespace-pre-wrap border-b py-2">{d.text} <span className="text-sm">(imagined)</span></p>)}</> : <p><UI>No dreams yet.</UI></p>;
 return <p>{t(name === "fridge" ? "No recipe cards yet." : "No music cards yet.")}</p>;
}
export function HomeScenes({home, decorations = [], room: controlledRoom, onRoomChange}: {home:HumanHome;decorations?: Decoration[]; room?: Room; onRoomChange?: (room: Room) => void}) {
 const { t, language } = useLanguage(); const { open } = useGamePanels();
 const weather=useWeather(home.human.location.label);
 const [localRoom,setLocalRoom]=useState<Room>("living_room"); const room = controlledRoom ?? localRoom; const [selected,setSelected]=useState<ObjectName|null>(null); const [now,setNow]=useState<Date|null>(null);
 const { play } = useGameAudio();
 const [selectedThought, setSelectedThought] = useState<{agentId: string; thought: Thought} | null>(null);
 const selectObject = (object: ObjectName | null) => { play(object ? "panelOpen" : "panelClose"); setSelected(object); };
 useEffect(() => { const tick=()=>setNow(new Date()); tick(); const timer=window.setInterval(tick,60000); return ()=>window.clearInterval(timer); },[]);
 const change=(next: Room)=>{ play("footstep"); if (onRoomChange) onRoomChange(next); else setLocalRoom(next); setSelected(null); setSelectedThought(null); };
 const index=rooms.findIndex(r=>r.id===room);
 const position=solarPosition(now ?? new Date("2026-01-01T12:00:00Z"),home.human.location.lat,home.human.location.lng);
 const phase=lightPhase(position.elevation,position.rising); const colors=lightColors(position.elevation);
 const night=1-Math.max(0,Math.min(1,(position.elevation+6)/18));
 const time=now ? new Intl.DateTimeFormat(language === "zh" ? "zh-CN" : "en",{timeZone:home.human.timezone,hour:"numeric",minute:"2-digit"}).format(now) : "Local time";
 const active=objects[room].find(o=>o.id===selected); const actors=homeActors(home); const finds=thoughtfulFinds(home);
 const background=(mode: "day" | "night")=>room === "living_room" ? `/assets/penny-kit/home/living-room-${mode}.png` : room === "bathroom" ? sceneImage("bathroom", mode) : `${PENNY_ART}${roomArt[room]}-${mode}.webp`;
 return <section aria-label="Interactive cottage" className="overflow-hidden rounded-2xl border border-[#bbae8f] bg-[#fffbed]">
 <div id="cottage-scene" role="region" aria-label={t(rooms[index].label)} className="relative aspect-[3/2] overflow-hidden border-y border-[#bbae8f]" style={{backgroundColor:colors.wall,containerType:"size"}}><div style={{position:"absolute",width:"max(100%, 150cqh)",height:"max(100%, 66.666667cqw)",left:"50%",top:"50%",transform:"translate(-50%, -50%)"}}>
 {rooms.filter(r => r.id !== room).map((r, i) => <button key={r.id} type="button" aria-label={`Go to ${r.label}`} onClick={() => change(r.id)} className="absolute z-[130] min-h-11 rounded-xl border border-[#b89770] bg-[#fffbedee] px-2 text-xs font-semibold shadow" style={{left: i === 0 ? "3%" : undefined, right: i === 1 ? "3%" : undefined, top:"45%"}}>🚪 {t(r.label)}</button>)}
 <img src={background("day")} alt="" className="pointer-events-none absolute inset-0 h-full w-full [image-rendering:pixelated]"/>
 <img src={background("night")} alt="" className="pointer-events-none absolute inset-0 h-full w-full [image-rendering:pixelated]" style={{opacity:night}}/>
 {room === "living_room" && <><img src="/assets/penny-kit/home/closet-day.png" alt="" className="pointer-events-none absolute inset-0 h-full w-full [image-rendering:pixelated]"/><img src="/assets/penny-kit/home/closet-night.png" alt="" className="pointer-events-none absolute inset-0 h-full w-full [image-rendering:pixelated]" style={{opacity:night}}/></>}
 {room === "living_room" && <WeatherEffects kind={weather} windowView/>}
 {objects[room].map(o=><button key={o.id} type="button" title={t(o.label)} aria-label={t(o.label)} aria-expanded={selected===o.id} onClick={()=>o.id === "closet" ? open("closet") : selectObject(selected===o.id?null:o.id)} className="absolute z-[110] min-h-6 min-w-6 rounded-lg hover:outline hover:outline-[#fffbed] focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-[#fffbed]" style={{left:`${o.x}%`,top:`${o.y}%`,width:`${o.w}%`,height:`${o.h}%`}}/>)}
 {actors.map(actor=><div key={actor.id} style={{visibility:actor.scene===room ? "visible" : "hidden"}} aria-hidden={actor.scene!==room}><SceneCharacter actor={actor} thoughtHome={home} onThought={thought => { setSelected(null); setSelectedThought({ agentId: actor.id, thought }); }} visible={actor.scene===room} label={`${actor.name} is in the ${rooms.find(r=>r.id===actor.scene)?.label ?? actor.scene}`}/></div>)}

 {Object.entries(supports).filter(([,seat])=>seat.scene===room).map(([id,seat])=><div key={id} aria-hidden="true" className="pointer-events-none absolute inset-0" style={{clipPath:seat.front,zIndex:seat.floor.y+1}}><img src={background("day")} alt="" className="absolute inset-0 h-full w-full [image-rendering:pixelated]"/><img src={background("night")} alt="" className="absolute inset-0 h-full w-full [image-rendering:pixelated]" style={{opacity:night}}/></div>)}
 {room === "living_room" && finds.length > 0 && <a href="#thoughtful-finds" aria-label={t("Thoughtful finds")} className="absolute left-[53%] top-[51%] z-[120] rounded bg-[#fffbed] px-2 text-sm shadow">▱ <span className="sr-only">{t("Thoughtful finds")}</span></a>}
 </div>{room === "living_room" && <button type="button" onClick={()=>open("closet")} className="absolute bottom-16 right-3 z-[140] min-h-11 rounded-lg border border-[#816248] bg-[#fffbed] px-3 min-[701px]:hidden">{t("Wardrobe")}</button>}</div>
 {room !== "living_room" && <div className="flex flex-wrap gap-2 border-b border-[#d3b795] px-3 py-2">{objects[room].map(o=><button key={o.id} type="button" aria-label={t(collectionLabels[o.id] ?? o.label)} aria-expanded={selected===o.id} onClick={()=>selectObject(selected===o.id?null:o.id)} className="min-h-11 rounded-full border border-[#d4c4a3] px-3 text-xs">{t(o.label)}</button>)}</div>}
 <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2 text-xs text-[#72523f]"><span>{t(rooms[index].label)} · {t(now ? phase : "checking the sky")}</span><span>{t("Explore the room")}</span></div>
 {selectedThought && <ThoughtDetail home={home} agentId={selectedThought.agentId} thought={selectedThought.thought} onClose={() => setSelectedThought(null)}/>}
 {active && <div role="region" aria-label={`${active.label} details`} className="border-t border-[#d3b795] bg-[#fffdf7] p-4 text-sm text-[#604331]"><div className="mb-2 flex justify-between gap-4"><h3 className="font-serif text-lg font-bold">{t(active.label)}</h3><button type="button" onClick={()=>selectObject(null)} aria-label={t("Close details")} className="min-h-11 rounded px-3">✕</button></div><ObjectContent name={active.id} home={home} phase={phase} time={time} weather={weather} decorations={decorations}/></div>}
 </section>;
}
export function ThoughtfulFinds({ home }: { home: HumanHome }) {
 const { t } = useLanguage(); const finds=thoughtfulFinds(home);
 return <section id="thoughtful-finds" aria-label={t("Thoughtful finds")} className="rounded-3xl border border-[#bbae8f] bg-[#fffbed] p-5"><h2 className="font-serif text-2xl">{t("Thoughtful finds")}</h2><p className="my-2 text-xs">{t("Owner only")}</p>{finds.length ? <div className="grid gap-3 sm:grid-cols-2">{finds.map(find=><details key={find.id} className="min-w-0 rounded-xl border border-[#d4c4a3] bg-[#f6f0db] p-3"><summary className="cursor-pointer break-words">▱ {t(find.kind)} · {find.title === "Memory" ? t(find.title) : find.title}</summary>{find.text && <p className="my-3 whitespace-pre-wrap break-words">{find.text}</p>}<p className="break-all text-xs">{t("Source")}: {find.source}</p></details>)}</div> : <p>{t("Nothing brought home yet.")}</p>}</section>;
}
