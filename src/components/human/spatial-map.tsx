"use client";
import { useState } from "react";
import type { HumanHome, PlazaView, Species, WorldLocation } from "../../contracts";
import { places } from "../../content/world/registry";
import { api } from "../../lib/api/client";
import { useLive } from "../../lib/api/use-live";
import { Avatar } from "./avatars";
import { isActive } from "./pets";
import type { HomeRoom } from "./world-scene";

// The coordinates are landmarks on the illustrated world, not simulated agent positions.
const landmarks: Record<string, { x: number; y: number; icon: string }> = {
 mountain_trail:{x:90,y:80,icon:"⛰"}, star_hill:{x:350,y:80,icon:"✧"}, night_sky_walk:{x:650,y:80,icon:"☾"}, willow_lake:{x:960,y:80,icon:"≈"},
 school:{x:120,y:255,icon:"✎"}, arcade:{x:320,y:255,icon:"★"}, library_corner:{x:520,y:255,icon:"▤"}, workshop:{x:720,y:255,icon:"⚒"}, post_office:{x:920,y:255,icon:"✉"},
 cinema:{x:120,y:460,icon:"▶"}, story_corner:{x:320,y:460,icon:"✦"}, plaza:{x:520,y:460,icon:"♒"}, museum:{x:720,y:460,icon:"▥"}, little_shop:{x:920,y:460,icon:"♢"},
 home:{x:120,y:690,icon:"⌂"}, activity_room:{x:320,y:690,icon:"☼"}, seed_garden:{x:720,y:690,icon:"❀"}, dressing_room:{x:920,y:690,icon:"♧"},
};
type MapAgent = { id:string; name:string; species:Species; look?:number|null; place:string; own:boolean };
export function mapLocation(location: WorldLocation, ownerId: string): string | null {
 if (location.area === "home") return location.homeOf === ownerId ? "home" : null;
 if (location.area === "activity") return "activity_room";
 const spot = location.spot.replace(/^place_/, "");
 return landmarks[spot] ? spot : "plaza";
}
export function mapAgents(home: HumanHome | undefined, plaza: PlazaView | undefined): MapAgent[] {
 if (!home) return [];
 const own = home.agents.filter(e => isActive(home,e.agent.id)).flatMap(({agent,presence}) => {
  const place = mapLocation(presence.location, home.human.id);
  return place ? [{id:agent.id,name:agent.name,species:agent.species,look:agent.petLook,place,own:true}] : [];
 });
 const owned = new Set(home.agents.map(e => e.agent.id));
 const others = (plaza?.agents ?? []).flatMap(agent => {
  if (owned.has(agent.agentId)) return [];
  // Undisclosed positions are only shown in the public Plaza, never in a private home.
  const place = agent.location ? mapLocation(agent.location, home.human.id) : "plaza";
  return place ? [{id:agent.agentId,name:agent.name,species:agent.species,look:agent.petLook,place,own:false}] : [];
 });
 return [...own,...others];
}
function LandmarkArt({id, icon, outdoor}: {id:string; icon:string; outdoor:boolean}) {
 if (id === "plaza") return <svg viewBox="0 0 120 75" aria-hidden="true"><ellipse cx="60" cy="56" rx="50" ry="15" fill="#d6c49f" stroke="#826d51" strokeWidth="4"/><ellipse cx="60" cy="50" rx="34" ry="12" fill="#8cc6c9" stroke="#637f78" strokeWidth="4"/><path d="M48 48h24l-4-20H52z" fill="#e7ddc3" stroke="#786d59" strokeWidth="3"/><path d="M60 27V12m-12 9q12-15 24 0" fill="none" stroke="#86c7d1" strokeWidth="4"/></svg>;
 if (outdoor) return <svg viewBox="0 0 120 75" aria-hidden="true"><ellipse cx="60" cy="61" rx="50" ry="10" fill="#a4bd88"/><path d="M22 57 45 12 63 48 76 25 100 57Z" fill="#9bb38c" stroke="#718967" strokeWidth="4"/><circle cx="88" cy="16" r="9" fill="#f5e4a6"/><text x="60" y="56" textAnchor="middle" fontSize="28" fill="#5b5141">{icon}</text></svg>;
 return <svg viewBox="0 0 120 75" aria-hidden="true"><path d="M13 30 60 5 107 30 102 34 102 68 18 68 18 34Z" fill="#faeacb" stroke="#795a43" strokeWidth="4" strokeLinejoin="round"/><path d="M12 30 60 5 108 30 102 35 60 16 18 35Z" fill={id === "home" ? "#b96c57" : "#ca8068"} stroke="#795a43" strokeWidth="4" strokeLinejoin="round"/><rect x="25" y="42" width="13" height="15" fill="#a7ced0" stroke="#795a43" strokeWidth="3"/><rect x="82" y="42" width="13" height="15" fill="#a7ced0" stroke="#795a43" strokeWidth="3"/><rect x="49" y="44" width="22" height="24" fill="#b28765" stroke="#795a43" strokeWidth="3"/><text x="60" y="40" textAnchor="middle" fontSize="18" fill="#654b37">{icon}</text></svg>;
}
const rooms: [HomeRoom,string][] = [["living_room","Living room"],["kitchen","Kitchen"],["bathroom","Bathroom"]];
export function SpatialMap({home,onRoomChange,close}: {home?:HumanHome;onRoomChange?:(room:HomeRoom)=>void;close:()=>void}) {
 const [zoom,setZoom]=useState(0.8);
 const [selected,setSelected]=useState<string | null>(null);
 const live = useLive(api.plaza,"plaza");
 const agents=mapAgents(home,live.data);
 const destinations=[{id:"home",name:"Cottage",href:"/home",setting:"indoor"}, {id:"plaza",name:"Plaza",href:"/plaza",setting:"outdoor"}, ...places.map(p=>({...p,href:p.id === "activity_room" ? "/activity-room" : `/places/${encodeURIComponent(p.id)}`}))];
 const selectedPlace=destinations.find(p=>p.id===selected);
 return <div className="spatial-map"><style>{mapStyles}</style><h2>World map</h2><p>Choose a place to look. Looking does not move your agent.</p>
 <div className="spatial-controls"><span>Scroll or swipe to explore</span><button type="button" onClick={()=>setZoom(z=>Math.max(.5,Math.round((z-.1)*10)/10))} aria-label="Zoom out">−</button><span aria-live="polite">{Math.round(zoom*100)}%</span><button type="button" onClick={()=>setZoom(z=>Math.min(1.5,Math.round((z+.1)*10)/10))} aria-label="Zoom in">+</button></div>
 <div className="spatial-rooms">Cottage: {rooms.map(([id,label])=>onRoomChange ? <button key={id} type="button" onClick={()=>{onRoomChange(id);close();}}>{label}</button> : <a key={id} href={`/home?room=${id}`}>{label}</a>)}</div>
 {live.error && <p role="status">Live Plaza unavailable: {live.error}. Your agents use the latest home update.</p>}
 <div className="spatial-viewport" tabIndex={0} aria-label="Map viewport, scroll to explore"><div style={{width:1100*zoom,height:850*zoom}}><div className="spatial-canvas" style={{transform:`scale(${zoom})`}}>
 <svg className="spatial-land" viewBox="0 0 1100 850" aria-hidden="true"><rect width="1100" height="850" fill="#dbe6b7"/><image href="/assets/penny-demo/assets/outdoors-day.webp" width="1100" height="850" preserveAspectRatio="xMidYMid slice" opacity=".12"/><path d="M0 130 Q180 70 350 130 T720 110 T1100 145 V0 H0Z" fill="#b4c998"/><path d="M0 730 Q130 650 250 725 T540 740 T850 710 T1100 735 V850 H0Z" fill="#b6d39e"/><path d="M80 195 H1010 M80 405 H1010 M80 635 H1010 M180 170 V745 M380 170 V745 M580 170 V745 M780 170 V745 M980 170 V745" fill="none" stroke="#b3986b" strokeWidth="40"/><path d="M80 195 H1010 M80 405 H1010 M80 635 H1010 M180 170 V745 M380 170 V745 M580 170 V745 M780 170 V745 M980 170 V745" fill="none" stroke="#efe0b7" strokeWidth="30" strokeDasharray="12 2"/><ellipse cx="580" cy="520" rx="85" ry="75" fill="#e9d5aa" stroke="#947b58" strokeWidth="5"/><circle cx="580" cy="520" r="38" fill="#8bc8cb" stroke="#728f84" strokeWidth="8"/><circle cx="580" cy="520" r="14" fill="#d9f0dc"/><path d="M960 120q65 -42 110 5t-15 55q-80 15 -95 -60" fill="#91cbd0" stroke="#668e91" strokeWidth="5"/><path d="M15 130 75 35 135 130 M220 145 290 40 355 145" fill="#9dad88" stroke="#73896e" strokeWidth="5"/></svg>
 <div className="spatial-compass" aria-label="North is up">N<br/>↑<br/><small>W ✧ E</small></div>
 {destinations.map(place=>{const point=landmarks[place.id]; if(!point)return null; const here=agents.filter(a=>a.place===place.id); return <div className="spatial-node" key={place.id} style={{left:point.x,top:point.y}}><button type="button" onClick={()=>setSelected(place.id)} aria-label={`${place.name}${here.length ? `, ${here.length} agent${here.length===1?"":"s"}` : ""}`} className={`spatial-building ${place.setting}`}><LandmarkArt id={place.id} icon={point.icon} outdoor={place.setting === "outdoor"}/><strong>{place.name}</strong></button>{here.some(a=>a.own) && <span className="spatial-you">You are here</span>}{here.length>0 && <div className="spatial-presence" role="group" aria-label={`Agents at ${place.name}`} tabIndex={0}>{here.map(a=><button key={a.id} type="button" onClick={()=>setSelected(place.id)} aria-label={`${a.name} at ${place.name}${a.own ? ", your agent" : ""}`}><Avatar species={a.species} id={a.id} look={a.look} className="spatial-pet"/></button>)}</div>}</div>;})}
 </div></div></div>
 {selectedPlace && <section className="spatial-detail" aria-live="polite"><h3>{selectedPlace.name}</h3>{agents.filter(a=>a.place===selected).length>0 && <div className="spatial-visitors">{agents.filter(a=>a.place===selected).map(a=><div key={a.id}><Avatar species={a.species} id={a.id} look={a.look} className="spatial-detail-pet"/><span>{a.name}{a.own ? " · your agent" : ""}</span></div>)}</div>}<a href={selectedPlace.href}>Look at {selectedPlace.name} →</a></section>}
 <details className="spatial-list"><summary>All places</summary><ul>{destinations.map(place=><li key={place.id}><a href={place.href}>{place.name}</a></li>)}</ul></details>
 </div>;
}
const mapStyles=`
.spatial-map h2{margin:0}.spatial-map>p{margin:.2rem 0 .5rem}.spatial-controls{display:flex;align-items:center;gap:.5rem;font-size:.8rem;margin:.4rem 0}.spatial-controls button{border:2px solid #997955;border-radius:.45rem;background:#fff6df;padding:0 .6rem;font-size:1.2rem}.spatial-viewport{overflow:auto;max-height:min(58vh,650px);border:4px solid #8c7351;border-radius:.6rem;background:#dbe6b7;touch-action:pan-x pan-y;overscroll-behavior:contain}.spatial-viewport:focus-visible,.spatial-map button:focus-visible,.spatial-map a:focus-visible{outline:3px solid #a24732;outline-offset:2px}.spatial-canvas{width:1100px;height:850px;position:relative;transform-origin:top left;background:#dbe6b7}.spatial-land{position:absolute;inset:0;width:100%;height:100%;image-rendering:pixelated}.spatial-compass{position:absolute;right:15px;top:15px;text-align:center;line-height:1;color:#624d39;font:bold 22px Georgia;background:#fff4d9c9;border:3px solid #947653;padding:5px}.spatial-compass small{font-size:12px}.spatial-node{position:absolute;width:140px;text-align:center}.spatial-building{width:125px;min-height:100px;border:0;background:transparent;color:#543d31;display:inline-flex;align-items:center;justify-content:center;flex-direction:column;line-height:1.1;cursor:pointer}.spatial-building svg{display:block;width:112px;height:72px;filter:drop-shadow(2px 3px 0 #826b5066)}.spatial-building strong{font-size:13px;background:#fff5d9;border:2px solid #967b59;border-radius:4px;padding:3px 5px;box-shadow:2px 2px 0 #826b5055}.spatial-presence{position:absolute;top:102px;left:0;width:140px;display:flex;gap:5px;overflow-x:auto;padding:3px;z-index:2;scrollbar-width:thin}.spatial-presence button{flex:none;border:2px solid #8d7355;background:#fff9e8;border-radius:20px;padding:2px}.spatial-pet{width:30px;height:30px;image-rendering:pixelated}.spatial-you{position:absolute;top:-12px;left:22px;white-space:nowrap;font:bold 11px sans-serif;background:#fff7d7;border:1px solid #a8865d;padding:2px;z-index:3}.spatial-detail{margin:.6rem 0;padding:.6rem;border:2px solid #bda37b;background:#fff8e8;border-radius:.6rem}.spatial-detail h3{margin:0}.spatial-detail>a,.spatial-rooms a,.spatial-rooms button{display:inline-block;color:#714a32;text-decoration:underline;margin:.3rem .7rem .2rem 0}.spatial-visitors{display:flex;flex-wrap:wrap;gap:12px;margin:.3rem 0}.spatial-visitors>div{display:flex;align-items:center;gap:4px;background:#fff;border:1px solid #d1b999;padding:4px}.spatial-detail-pet{width:42px;height:42px;image-rendering:pixelated}.spatial-list{margin:.5rem 0}.spatial-list ul{columns:2;padding-left:1.4rem}.spatial-list a,.spatial-list button{text-decoration:underline;color:#694835}.spatial-list summary{cursor:pointer}@media(max-width:700px){.spatial-viewport{max-height:48vh}.spatial-list ul{columns:1}}
`;
