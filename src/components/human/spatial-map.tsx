"use client";
import { useState } from "react";
import { useLanguage } from "./language";
import type { HumanHome, PlazaView, Species, WorldLocation } from "../../contracts";
import { places } from "../../content/world/registry";
import { api } from "../../lib/api/client";
import { useLive } from "../../lib/api/use-live";
import { Avatar } from "./avatars";
import { useNight } from "./place-scene";
import { isActive } from "./pets";
import type { HomeRoom } from "./world-scene";
import { KitIcon } from "./ui-kit";
import mapDay from "../../../public/assets/map/world-map-day.webp";
import mapNight from "../../../public/assets/map/world-map-night.webp";

// The world map art is a 768x512 pixel grid (public/assets/map/world-map-*.webp, 2x upscaled),
// shown on a 1152x768 canvas: one art pixel = 1.5 canvas units. North is up.
export const MAP_SIZE = { w: 1152, h: 768 };
const COMPASS_NORTH = { x: 78, y: 648 };
// Hotspot centres (and sizes) over each drawn landmark, in canvas units. These are places on
// the illustration, not simulated agent positions. The label sits just below each hotspot.
type Landmark = { x: number; y: number; w?: number; h?: number };
export const landmarks: Record<string, Landmark> = {
 mountain_trail:{x:207,y:150,w:120,h:96}, star_hill:{x:594,y:72,w:72,h:66}, night_sky_walk:{x:1005,y:150,w:150,h:100}, willow_lake:{x:1036,y:430,w:180,h:170},
 school:{x:354,y:203,w:90}, library_corner:{x:459,y:203}, museum:{x:690,y:206,w:96}, post_office:{x:795,y:206},
 cinema:{x:357,y:355,w:80}, arcade:{x:441,y:357}, plaza:{x:576,y:408,w:150,h:120}, little_shop:{x:711,y:359}, dressing_room:{x:792,y:359},
 story_corner:{x:362,y:527,w:112}, activity_room:{x:489,y:530,w:90}, workshop:{x:700,y:527,w:110},
 home:{x:134,y:393,w:186,h:118}, seed_garden:{x:960,y:681,w:200,h:110},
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
const rooms: [HomeRoom,string][] = [["living_room","Living room"],["kitchen","Kitchen"],["bathroom","Bathroom"]];
type PlazaLive = { data?: PlazaView; error?: string };
export function SpatialMap(props: {home?:HumanHome;onRoomChange?:(room:HomeRoom)=>void;close:()=>void;plazaLive?:PlazaLive}) {
 return props.plazaLive ? <MapContent {...props} live={props.plazaLive}/> : <IndependentMap {...props}/>;
}
function IndependentMap(props: {home?:HumanHome;onRoomChange?:(room:HomeRoom)=>void;close:()=>void}) {
 const live = useLive(api.plaza,"plaza");
 return <MapContent {...props} live={live}/>;
}
function MapContent({home,onRoomChange,close,live}: {home?:HumanHome;onRoomChange?:(room:HomeRoom)=>void;close:()=>void;live:PlazaLive}) {
 const { t } = useLanguage();
 const [zoom,setZoom]=useState(0.8);
 const [selected,setSelected]=useState<string | null>(null);
 const night = useNight(home);
 const agents=mapAgents(home,live.data);
 const destinations=[{id:"home",name:"Cottage",href:"/home",setting:"indoor"}, {id:"plaza",name:"Plaza",href:"/plaza",setting:"outdoor"}, ...places.map(p=>({...p,href:p.id === "activity_room" ? "/activity-room" : `/places/${encodeURIComponent(p.id)}`}))];
 const selectedPlace=destinations.find(p=>p.id===selected);
 const roomLinks=()=>rooms.map(([id,label])=>onRoomChange ? <button key={id} type="button" onClick={()=>{onRoomChange(id);close();}}>{label}</button> : <a key={id} href={`/home?room=${id}`}>{label}</a>);
 return <div className="spatial-map"><style>{mapStyles}</style><h2>World map</h2><p>Choose a place to look. Looking does not move your agent.</p>
 <div className="spatial-controls"><span>Scroll or swipe to explore</span><button type="button" onClick={()=>setZoom(z=>Math.max(.5,Math.round((z-.1)*10)/10))} aria-label="Zoom out"><KitIcon name="zoom-out"/></button><span aria-live="polite">{Math.round(zoom*100)}%</span><button type="button" onClick={()=>setZoom(z=>Math.min(1.5,Math.round((z+.1)*10)/10))} aria-label="Zoom in"><KitIcon name="zoom-in"/></button></div>
 <div className="spatial-rooms">Cottage: {roomLinks()}</div>
 {live.error && <p role="status">Live Plaza is unavailable. Your agents use the latest home update.</p>}
 <div className="spatial-viewport" tabIndex={0} aria-label="Map viewport, scroll to explore"><div style={{width:MAP_SIZE.w*zoom,height:MAP_SIZE.h*zoom}}><div className="spatial-canvas" style={{transform:`scale(${zoom})`}}>
 <img className="spatial-art" src={mapDay.src} alt="" draggable={false}/>
 {night>0 && <img className="spatial-art" data-map-night src={mapNight.src} alt="" draggable={false} style={{opacity:night}}/>}
 <span className="spatial-north" role="img" aria-label="North is up" style={{left:COMPASS_NORTH.x,top:COMPASS_NORTH.y}}>N</span>
 {destinations.map(place=>{const point=landmarks[place.id]; if(!point)return null; const here=agents.filter(a=>a.place===place.id); return <div className="spatial-node" key={place.id} style={{left:point.x,top:point.y,width:point.w ?? 78,height:point.h ?? 66}}>{here.some(a=>a.own) && <span className="spatial-you">{t(here.filter(a=>a.own).length === 1 ? "Your agent" : "Your agents")}</span>}<button type="button" onClick={()=>setSelected(place.id)} aria-label={`${place.name}${here.length ? `, ${here.length} agent${here.length===1?"":"s"}` : ""}`} className={`spatial-hotspot ${place.setting}${selected===place.id ? " is-selected" : ""}`}><strong>{place.name}</strong></button>{here.length>0 && <div className="spatial-presence" role="group" aria-label={`Agents at ${place.name}`} tabIndex={0}>{here.map(a=><button key={a.id} type="button" onClick={()=>setSelected(place.id)} aria-label={`${a.name} at ${place.name}${a.own ? ", your agent" : ""}`}><Avatar species={a.species} id={a.id} look={a.look} className="spatial-pet"/></button>)}</div>}</div>;})}
 </div></div></div>
 {selectedPlace && <section className="spatial-detail uk-note" aria-live="polite"><h3>{selectedPlace.name}</h3>{agents.filter(a=>a.place===selected).length>0 && <div className="spatial-visitors">{agents.filter(a=>a.place===selected).map(a=><div key={a.id}><Avatar species={a.species} id={a.id} look={a.look} className="spatial-detail-pet"/><span>{a.name}{a.own ? " · your agent" : ""}</span></div>)}</div>}{selectedPlace.id==="home" && <div className="spatial-rooms">Rooms: {roomLinks()}</div>}<a href={selectedPlace.href}>Look at {selectedPlace.name} <KitIcon name="mini-arrow-right" alt="→"/></a></section>}
 <details className="spatial-list"><summary>All places</summary><ul>{destinations.map(place=><li key={place.id}><a href={place.href}>{place.name}</a></li>)}</ul></details>
 </div>;
}
const mapStyles=`
.spatial-map h2{margin:0}.spatial-map>p{margin:.2rem 0 .5rem}.spatial-controls{display:flex;align-items:center;flex-wrap:wrap;gap:.5rem;font-size:.8rem;margin:.4rem 0}.spatial-controls button{display:inline-flex;align-items:center;justify-content:center;min-width:44px;min-height:44px;border:0;padding:0;background:none}.spatial-viewport{overflow:auto;max-height:min(58vh,650px);border-style:solid;border-color:transparent;border-width:7px;border-image:url(/assets/ui-kit/chip-hud.png) 6/12px repeat;image-rendering:pixelated;background:#596c38;background-clip:padding-box;touch-action:pan-x pan-y;overscroll-behavior:contain}.spatial-viewport:focus-visible,.spatial-map button:focus-visible,.spatial-map a:focus-visible{outline:3px solid #a24732;outline-offset:2px}.spatial-canvas{width:1152px;height:768px;position:relative;transform-origin:top left;background:#596c38}.spatial-art{position:absolute;inset:0;width:100%;height:100%;image-rendering:pixelated;pointer-events:none;user-select:none}.spatial-north{position:absolute;transform:translate(-50%,-50%);font:bold 15px Georgia,serif;color:#7a2e2e;text-shadow:0 0 2px #fff4d9,0 0 2px #fff4d9}.spatial-node{position:absolute;transform:translate(-50%,-50%)}.spatial-hotspot{position:absolute;inset:0;border:0;padding:0;background:transparent;border-radius:12px;cursor:pointer;color:#543d31}.spatial-hotspot:hover,.spatial-hotspot.is-selected{background:#fff6d62e;box-shadow:inset 0 0 0 2px #fff4d6b3}.spatial-hotspot strong{position:absolute;left:50%;top:100%;transform:translate(-50%,1px);white-space:nowrap;font-size:13px;line-height:1.1;border-style:solid;border-color:transparent;border-width:4px;border-image:url(/assets/ui-kit/nameplate.png) 3 fill/6px repeat;image-rendering:pixelated;padding:0 3px;filter:drop-shadow(1px 2px 0 #33242055)}.spatial-hotspot:hover strong,.spatial-hotspot.is-selected strong{border-image-source:url(/assets/ui-kit/nameplate-active.png)}.spatial-presence{position:absolute;top:calc(100% + 24px);left:50%;transform:translateX(-50%);max-width:170px;display:flex;gap:5px;overflow-x:auto;padding:3px;z-index:2;scrollbar-width:thin}.spatial-presence button{flex:none;border:2px solid #8d7355;background:#fff9e8;border-radius:20px;padding:2px}.spatial-pet{width:30px;height:30px;image-rendering:pixelated}.spatial-you{position:absolute;bottom:100%;left:50%;transform:translate(-50%,-2px);white-space:nowrap;font:bold 11px sans-serif;border-style:solid;border-color:transparent;border-width:3px;border-image:url(/assets/ui-kit/nameplate.png) 3 fill/6px repeat;image-rendering:pixelated;padding:0 2px;z-index:3}.spatial-detail{margin:.6rem 0;padding:.3rem}.spatial-detail h3{margin:0}.spatial-detail>a,.spatial-rooms a,.spatial-rooms button{display:inline-block;color:#714a32;text-decoration:underline;margin:.3rem .7rem .2rem 0}.spatial-visitors{display:flex;flex-wrap:wrap;gap:12px;margin:.3rem 0}.spatial-visitors>div{display:flex;align-items:center;gap:4px;background:#fff;border:1px solid #d1b999;padding:4px}.spatial-detail-pet{width:42px;height:42px;image-rendering:pixelated}.spatial-list{margin:.5rem 0}.spatial-list ul{columns:2;padding-left:1.4rem}.spatial-list a,.spatial-list button{text-decoration:underline;color:#694835}.spatial-list summary{cursor:pointer}@media(max-width:700px){.spatial-viewport{max-height:48vh}.spatial-list ul{columns:1}}
`;
