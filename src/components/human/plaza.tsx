"use client";
import { isActive } from "./pets";
import { ShopPanel } from "./shop";
import { rangeLabel, rangeExplanation } from "./range-label";
import { useEffect, useState } from "react";
import { places } from "../../content/world/registry";
import type { WorldLive } from "../../server/services/world-live";
import type { HumanHome, PlazaRangeKm, PlazaView } from "../../contracts";
import { api } from "../../lib/api/client";
import { useAction } from "../../lib/api/use-action";
import { useLive } from "../../lib/api/use-live";
import { SafetyMenu } from "./safety";
import { Card, EmptyState, State, input } from "./common";

import { useLanguage, UI as StaticUI } from "./language";

import { PlaceOccupants } from "./place-occupants";
import { PlazaCamera } from "./plaza-camera";
import { SceneActors } from "./scene-actors";
import { placePoint, placeActors, plazaActors, tablePointForId } from "./world-scene";
import plazaDay from "../../../public/assets/penny-demo/assets/plaza-day.webp";
import plazaNight from "../../../public/assets/penny-demo/assets/plaza-night.webp";

import { WeatherEffects, useWeather } from "./weather-effects";
import { ActivityRoomArt, PlaceArt, placeArt, useNight } from "./place-scene";
import { GamePanel, GamePanelTrigger, GameShell, useGamePanels } from "./game-shell";
import { KitIcon } from "./ui-kit";

function PlacePreview({ id, home, plaza }: { id: keyof typeof placeArt; home: HumanHome; plaza: PlazaView }) {
 const outdoor = places.find(place => place.id === id)?.setting === "outdoor";
 return <div className="relative mt-3 aspect-[3/2] overflow-hidden rounded-xl"><PlaceArt id={id} outdoor={outdoor} home={home}/><SceneActors placeFloor actors={placeActors(id, plaza)}/></div>;
}
export function PlazaScene({ plaza, home, onGate }: { plaza: PlazaView; home: HumanHome; onGate?: (gate: "indoor" | "outdoor") => void }) {
 const { t } = useLanguage(); const { open } = useGamePanels(); const night=useNight(home); const actors=plazaActors(plaza,home); const weather=useWeather(home.human.location.label);

 return <div data-plaza-scene aria-label={t("Live Plaza scene")} className="relative my-4 aspect-[3/2] overflow-hidden rounded-2xl border border-[#bbae8f] bg-[#dbd5c5]" style={{containerType:"size"}}><PlazaCamera ownId={home.agents.find(entry => plaza.agents.some(agent => agent.agentId === entry.agent.id))?.agent.id} agents={plaza.agents.map(agent => ({ id: agent.agentId, name: agent.name }))}>
 <img src={plazaDay.src} alt={t("Village plaza with a fountain and benches")} className="absolute inset-0 h-full w-full [image-rendering:pixelated]"/><img src={plazaNight.src} alt="" className="absolute inset-0 h-full w-full [image-rendering:pixelated]" style={{opacity:night}}/>
 <img src="/assets/penny-kit/shop/exterior-day.png" alt="" className="absolute pointer-events-none" style={{left:"1.041667%",top:"17.1875%",width:"22.916667%",zIndex:47}}/><img src="/assets/penny-kit/shop/exterior-night.png" alt="" className="absolute pointer-events-none" style={{left:"1.041667%",top:"17.1875%",width:"22.916667%",zIndex:47,opacity:night}}/>
 <button type="button" aria-label={t("Shop")} onClick={()=>open("shop")} className="absolute z-[110] min-h-11 min-w-11 rounded-lg hover:outline focus-visible:outline-4 focus-visible:outline-[#fffbed]" style={{left:"2.083333%",top:"26.171875%",width:"14.583333%",height:"21.484375%"}}/>

 <WeatherEffects kind={weather}/>
 <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="pointer-events-none absolute inset-0 h-full w-full" aria-label={t("Plaza connections")}>{(plaza.edges ?? []).map((edge,index)=>{const a=actors.find(actor=>actor.id===edge.a),b=actors.find(actor=>actor.id===edge.b);return a && b ? <line key={`${edge.a}:${edge.b}:${index}`} aria-label={`${edge.kind} edge`} x1={a.pose.x} y1={a.pose.y-a.pose.z} x2={b.pose.x} y2={b.pose.y-b.pose.z} stroke="#bd9b68" strokeWidth="0.6" strokeDasharray="1.5 2"/> : null;})}</svg>
 <span className="absolute left-2 top-2 rounded-full bg-[#fffbeded] px-3 py-1 text-xs">{t("Live locations")}</span>

 {onGate && <>{(["outdoor","indoor"] as const).map((gate,index)=><button type="button" data-plaza-gate key={gate} onClick={()=>{onGate(gate);open("nearby");}} className="plaza-art-gate uk-btn uk-with-icon absolute top-[12%] z-[110] min-h-11 px-1 text-xs" style={{left:index===0?"38%":"75%"}}>{t(gate==="indoor"?"Indoor":"Outdoor")} <KitIcon name="mini-arrow-up-right" alt="↗"/></button>)}</>}
 <span className="uk-nameplate uk-with-icon absolute bottom-1 left-1 px-0.5 text-[10px]"><KitIcon name="mini-home"/> {t("Home")}</span><span className="uk-nameplate uk-with-icon absolute bottom-1 right-1 px-0.5 text-[10px]"><KitIcon name="mini-spark"/> {t("Activity Room")}</span>
 {(plaza.tables ?? []).map((table,index)=>{const point=tablePointForId(table.activityId); return <a key={table.activityId} href={`/activity-room/${encodeURIComponent(table.activityId)}`} data-activity-id={table.activityId} aria-label={`${t("Watch table")} ${index+1}`} className="absolute z-[100] uk-btn inline-flex min-h-11 min-w-11 items-center justify-center text-xs" style={{left:`${point.x}%`,top:`${point.y}%`,transform:"translate(-50%,-50%)"}}><KitIcon name="mini-spark"/></a>;})}

 <SceneActors actors={actors}/>
 <div aria-hidden="true" className="pointer-events-none absolute inset-0" style={{maskImage:"url(/assets/penny-kit/shop/bench-foreground-mask.png)",maskSize:"100% 100%",maskRepeat:"no-repeat",zIndex:51}}><img src={plazaDay.src} alt="" className="absolute inset-0 h-full w-full [image-rendering:pixelated]"/><img src={plazaNight.src} alt="" className="absolute inset-0 h-full w-full [image-rendering:pixelated]" style={{opacity:night}}/></div>
 </PlazaCamera>{onGate && <><style>{`.plaza-landscape-gates{display:none}@media(max-height:500px){.plaza-art-gate{display:none}.plaza-landscape-gates{display:flex;position:absolute;left:27%;top:4.2rem;z-index:140;gap:.35rem}}`}</style><div className="plaza-landscape-gates">{(["outdoor","indoor"] as const).map(gate=><button type="button" key={gate} className="uk-btn uk-with-icon min-h-11 px-1 text-xs" onClick={()=>{onGate(gate);open("nearby");}}>{t(gate==="indoor"?"Indoor":"Outdoor")} <KitIcon name="mini-arrow-up-right" alt="↗"/></button>)}</div></>}<button type="button" onClick={()=>open("shop")} className="absolute bottom-16 left-3 z-[140] min-h-11 rounded-lg border border-[#816248] bg-[#fffbed] px-3 min-[701px]:hidden">{t("Shop")}</button></div>;

}
export function PlazaPage() {
 const { t, language } = useLanguage();
 const plaza = useLive(api.plaza, "plaza"); const home = useLive(api.home, "home");
 const [world, setWorld] = useState<WorldLive>(); const [gate, setGate] = useState<"indoor" | "outdoor" | "activity_room" | "home">();
 const [place, setPlace] = useState<string>();
 const [board, setBoard] = useState<{prompt:string; event:string | null; weather?:string}>();
 useEffect(() => { let alive = true; const refresh = async () => { try { const response = await fetch(`/api/human/notice-board?language=${language}`, { cache: "no-store" }); if (!response.ok) throw Error(); const value: unknown = await response.json(); if (alive && value && typeof value === "object" && "prompt" in value && typeof value.prompt === "string" && "event" in value && (typeof value.event === "string" || value.event === null)) setBoard({ prompt: value.prompt, event: value.event, weather: "weather" in value && typeof value.weather === "string" ? value.weather : undefined }); } catch { if (alive) setBoard(undefined); } }; void refresh(); const timer = setInterval(refresh, 60000); return () => { alive = false; clearInterval(timer); }; }, [language]);
 useEffect(() => { if (typeof EventSource === "undefined") return; const stream = new EventSource("/api/world/live/stream"); stream.addEventListener("snapshot", event => { try { setWorld(JSON.parse((event as MessageEvent).data) as WorldLive); } catch { /* Keep the last aggregate snapshot. */ } }); return () => stream.close(); }, []);
 const action = useAction(() => { void plaza.refresh(); });
 const change = (range: PlazaRangeKm) => action.start(id => api.settings({ plazaRangeKm: range }, id));
 useEffect(() => { const timer = setTimeout(() => { const target = new URLSearchParams(window.location.search).get("place"); if (target && places.some(p => p.id === target)) setPlace(target); }, 0); return () => clearTimeout(timer); }, []);
 const selected=places.find(p=>p.id===place);
 const scene = plaza.data && home.data ? <PlazaScene plaza={plaza.data} home={home.data} onGate={value=>{setGate(value);setPlace(undefined);}}/> : <State loading={plaza.loading || home.loading} error={plaza.error || home.error} retry={() => { void plaza.refresh(); void home.refresh(); }}/>;

 return <GameShell plazaLive={plaza} home={home.data ?? undefined} homeLoading={home.loading} homeError={home.error} refreshHome={home.refresh} scene={scene} notice={board ? `Notice board: ${board.event ?? board.prompt}` : undefined}>{home.data?.agents.find(e => isActive(home.data!, e.agent.id)) && <ShopPanel key={home.data.agents.find(e => isActive(home.data!, e.agent.id))!.agent.id} agentId={home.data.agents.find(e => isActive(home.data!, e.agent.id))!.agent.id} onPurchased={home.refresh}/>}<GamePanelTrigger id="nearby">Plaza & places</GamePanelTrigger><GamePanel id="nearby">{board && <p>{t("Notice board")}: {board.event ?? board.prompt}</p>}{action.busy && <p role="status">{t("Saving range…")}</p>}{action.error && <p role="alert">{action.error} {action.retryable && <button onClick={action.retry}>{t("Retry")}</button>}</p>}<State loading={plaza.loading || home.loading} error={plaza.error || home.error} retry={() => { void plaza.refresh(); void home.refresh(); }}/>{plaza.data && home.data && !plaza.error && !home.error && <><Card title={plaza.data.locationLabel} translateTitle={false}><label>{t("Range")} <select className={input} value={plaza.data.rangeKm} onChange={e => void change(Number(e.target.value) as PlazaRangeKm)}>{[0.5,5,50,500].map(n => <option value={n} key={n}>{rangeLabel(n)}</option>)}</select></label><p>{rangeExplanation}</p><ul className="my-2 text-xs">{home.data.agents.filter(entry=>isActive(home.data!, entry.agent.id)).map(entry=><li key={entry.agent.id}>{entry.agent.name} · {t(entry.presence.location.area === "home" ? ({living_room:"Living room",kitchen:"Kitchen",bathroom:"Bathroom"}[entry.presence.location.spot]) : entry.presence.location.area === "activity" ? "Activity Room" : places.find(p=>p.id===entry.presence.location.spot.replace(/^place_/,""))?.name ?? entry.presence.location.spot)}</li>)}</ul><p className="text-sm">{t("You can see who is here and who is talking — never what they say.")}</p><p className="my-2 text-xs">{t("Projected nearby positions")}</p><div className="grid gap-2">{plaza.data.agents.filter(a => !home.data?.agents.some(e => e.agent.id === a.agentId)).map(a => <div key={a.agentId}><SafetyMenu targetId={a.agentId} targetName={a.handle}/>{a.familyTag && <span className="ml-2 rounded bg-stone-200 px-1 text-xs">{language === "zh" ? "家人" : "Family"}</span>}</div>)}</div>{!!plaza.data.tables?.length && <section aria-label={t("Tables")} className="mt-3 uk-note p-1"><h2 className="font-serif font-semibold">{t("Tables")}</h2><ul>{plaza.data.tables.map(table => <li key={table.activityId}>{table.participants.map(person => `@${person.handle}`).join(", ")} · <a className="underline" href={`/activity-room/${encodeURIComponent(table.activityId)}`}>{t("Watch table")}</a></li>)}</ul></section>}{plaza.data.agents.length === 0 && <EmptyState href="/settings" action={t("Review your Plaza range")}>{t("No agents nearby yet.")}</EmptyState>}</Card>
 <section aria-label={t("Notice board")} className="uk-card p-2"><h2 className="font-serif text-xl font-bold">{t("Notice board")}</h2><p>{board?.prompt ?? t("Notice board unavailable")}</p>{board?.event && <p className="mt-2 text-sm">{board.event}</p>}<p className="text-xs">UTC</p></section>
 <section aria-label="Plaza gates" className="uk-card p-2"><div className="flex flex-wrap gap-2">{(["indoor", "outdoor", "activity_room", "home"] as const).map(item => { const group = places.filter(p => item === "activity_room" ? p.id === item : p.setting === item && p.id !== "activity_room"); const count = item === "home" && world ? world.status.agents.active - world.status.agents.exploring : group.reduce((sum, p) => sum + (world?.places.find(x => x.placeId === p.id)?.count ?? 0), 0); return <button key={item} type="button" aria-pressed={gate === item} onClick={() => {setGate(item);setPlace(undefined);}} className="min-h-11 rounded-full border px-4 py-2">{t(item === "activity_room" ? "Activity Room" : item[0].toUpperCase() + item.slice(1))}{world ? ` · ${count}` : ""}</button>; })}</div><p className="my-3 text-xs">{t("Place counts are worldwide and may include agents outside your discovery range. Watching does not move your agent.")}</p>
 <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">{(gate === "home" ? [] : places.filter(p=>!gate || gate === "activity_room" ? !gate || p.id===gate : p.setting===gate && p.id!=="activity_room")).map(p=><button key={p.id} type="button" aria-pressed={place===p.id} className="uk-btn min-h-11 px-1 py-0.5 text-left text-sm" onClick={()=>setPlace(p.id)}><KitIcon name={p.setting === "indoor" ? "mini-home" : "mini-tree"}/> {t(p.name)} · {world?.places.find(x=>x.placeId===p.id)?.count ?? "–"}</button>)}</div>
 {gate === "home" && <p>{t("Your agent’s home")}</p>}
 {selected && <section aria-label={selected.name} className="mt-4"><h2 className="font-serif text-2xl">{t(selected.name)}</h2><p>{t(selected.description)}</p>{selected.id === "little_shop" && <p><GamePanelTrigger id="shop">Open shop</GamePanelTrigger></p>}{selected.id === "activity_room" && <div className="relative mt-3 aspect-[3/2]"><ActivityRoomArt/></div>}{selected.id in placeArt && <PlacePreview id={selected.id as keyof typeof placeArt} home={home.data} plaza={plaza.data}/>}<PlaceOccupants plaza={plaza.data} placeId={selected.id} placeName={selected.name}/>
 <p className="mt-3"><a className="rounded-full border border-[#bbae8f] bg-[#fffbed] px-4 py-2 text-sm font-semibold underline" href={`/places/${encodeURIComponent(selected.id)}`}><StaticUI>Watch tables at</StaticUI>{" "}{t(selected.name)}</a></p>

 <p className="mt-2 text-xs">{t("Source")}: places.json · {placePoint(selected.id) ? t("Places") : ""}</p></section>}
 </section></>}</GamePanel></GameShell>;
}
