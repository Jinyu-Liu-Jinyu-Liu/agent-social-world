import type { HumanHome, Movement, PlazaView, Species, WorldLocation } from "../../contracts";
import places from "../../content/world/places.json";
import { isActive, defaultPetLook } from "./pets";
import { sceneObjects } from "./scene-objects";

export const PENNY_ART = "/assets/penny-demo/assets/";
export type HomeRoom = "living_room" | "kitchen" | "bathroom";
export type Point = { x: number; y: number };
export type Pose = Point & { z: number; support?: string };
export type SceneActor = { id: string; name: string; handle?: string; species: Species; look?: number | null; sleeping?: boolean; scene: string; pose: Pose; idle: boolean; chatting?: boolean; activityId?: string; eventPlace?: string; visualSlot?: number; worldCell?: number; movement?: Movement; scale?: number; startAtPose?: boolean };
// Contact, approach, exit and occlusion coordinates are Penny physics.js support geometry.
export const supports = {
 sofa: { scene: "living_room", floor: { x: 44, y: 57 }, contact: { x: 44, y: 42.5 }, approach: { x: 32, y: 64 }, exit: { x: 30, y: 66 }, front: "polygon(35% 45%,67% 45%,67% 49%,35% 49%)" },
 left: { scene: "kitchen", floor: { x: 22, y: 94 }, contact: { x: 22, y: 77.3 }, approach: { x: 12, y: 94 }, exit: { x: 12, y: 96 }, front: "polygon(13% 79%,31% 79%,31% 83%,13% 83%)" },
 right: { scene: "kitchen", floor: { x: 84, y: 94 }, contact: { x: 84, y: 77.3 }, approach: { x: 94, y: 94 }, exit: { x: 94, y: 96 }, front: "polygon(74% 79%,94% 79%,94% 83%,74% 83%)" },
 bench: { scene: "plaza", floor: { x: 23, y: 50 }, contact: { x: 23, y: 37.8 }, approach: { x: 34, y: 50 }, exit: { x: 36, y: 52 }, front: "polygon(10% 40%,33% 40%,33% 43%,10% 43%)" },
} satisfies Record<string, { scene: string; floor: Point; contact: Point; approach: Point; exit: Point; front: string }>;
export function supportedPose(id: keyof typeof supports): Pose {
 const support = supports[id]; return { ...support.floor, z: support.floor.y - support.contact.y, support: id };
}
export const roomArt: Record<HomeRoom, string> = { living_room: "sofa-v3", kitchen: "kitchen-v3", bathroom: "storage-v3" };
export function spriteSkin(species: Species, id: string) { return defaultPetLook(species, id); }
export function homeActors(home: HumanHome): SceneActor[] {
 const occupied = new Set<string>();
 const standing = new Map<HomeRoom, number>();
 const inRooms = home.agents.filter(({ agent, presence }) => isActive(home, agent.id) && presence.location.area === "home" && presence.location.homeOf === home.human.id);
 const roomPositions = new Map<HomeRoom, Point[]>();
 return home.agents.flatMap(({ agent, presence }) => {
  if (!isActive(home, agent.id)) return [];
  const location = presence.location;
  if (location.area !== "home" || location.homeOf !== home.human.id) return [];
  const candidates = location.spot === "living_room" ? ["sofa"] as const : location.spot === "kitchen" ? ["left", "right"] as const : [];
  const seat = candidates.find(id => !occupied.has(id)); if (seat) occupied.add(seat);
  // Seating is presentation within the reported room, never a simulated action or reward.
  const index = standing.get(location.spot) ?? 0;
  if (!seat) standing.set(location.spot,index+1);
  const count = inRooms.filter(entry => entry.presence.location.area === "home" && entry.presence.location.spot === location.spot).length;
  const prior = roomPositions.get(location.spot) ?? [];
  let floor = nearestFloor(location.spot,{ x: 12 + index * 12, y: location.spot === "kitchen" ? 100 : 85 });
  if (!seat && count > 2) {
   const choices: Point[] = [];
   for (let x = 6; x <= 94; x += 2) for (let y = 54; y <= (location.spot === "kitchen" ? 100 : 96); y += 2) if (walkable(location.spot, x, y)) choices.push({ x, y });
   const separation = (point: Point) => Math.min(...prior.map(other => (point.x - other.x) ** 2 + ((point.y - other.y) * 1.5) ** 2));
   if (prior.length) floor = choices.reduce((best, point) => separation(point) > separation(best) ? point : best, choices[0]);
  }
  const pose = seat ? supportedPose(seat) : { ...floor, z: 0 };
  prior.push(pose); roomPositions.set(location.spot, prior);
  // Fit the existing sprite width into the room's central 80% as the household grows.
  const spriteWidth = location.spot === "kitchen" ? 25.6 : location.spot === "bathroom" ? 17.6 : 16.8;
  const scale = Math.min(1, 80 / (count * spriteWidth));
  return [{ id: agent.id, name: agent.name, species: agent.species, look: agent.petLook, sleeping: presence.sleeping, scene: location.spot, pose, scale, idle: presence.driverState === "idle" }];
 });
}
export function placePoint(id: string): Point | undefined {
 const index = places.findIndex(place => place.id === id);
 if (index < 0) return undefined;
 // Places appear at their indoor/outdoor gate approaches in the Plaza overview.
 // Their full room view uses a separate floor; registry order spaces arrivals along each gate.
 return { x: (places[index].setting === "indoor" ? 78 : 14) + index % 3 * 5, y: 54 + Math.floor(index / 3) * 4 };
}
export function locationPoint(location: WorldLocation): { scene: string; pose: Pose } {
 if (location.area === "home") return { scene: "plaza", pose: { x: 8, y: 91, z: 0 } };
 if (location.area === "activity") return { scene: "plaza", pose: { x: 90, y: 88, z: 0 } };
 const spot = location.spot.replace(/^place_/, "");
 if (spot === "bench") return { scene: "plaza", pose: supportedPose("bench") };
 const point = placePoint(spot) ?? ({ fountain: { x: 48, y: 78 }, garden: { x: 82, y: 76 }, notice_board: { x: 82, y: 50 }, gate_indoor: { x: 80, y: 24 }, gate_outdoor: { x: 20, y: 24 } } as Record<string, Point>)[spot];
 return { scene: "plaza", pose: { ...(point ?? { x: 48, y: 82 }), z: 0 } };
}
export function tablePoint(index: number): Point { return { x: 18 + index % 4 * 21, y: 80 + Math.floor(index / 4) * 6 }; }
/** Stable across viewers whose visibility filters produce different table arrays. */
export function tablePointForId(id: string): Point {
 const hash = Array.from(id).reduce((value, c) => (Math.imul(value, 31) + c.charCodeAt(0)) >>> 0, 0);
 return tablePoint(hash % 12);
}
export function plazaActors(plaza: PlazaView, home: HumanHome): SceneActor[] {
 // The server's active-agent projection is authoritative; Home can lag behind it.
 return plaza.agents.filter(agent => {
  const location = agent.location ?? home.agents.find(entry => entry.agent.id === agent.agentId)?.presence.location;
  // An undisclosed other-agent location retains the server's public Plaza projection.
  return !location || location.area === "plaza" && !location.spot.startsWith("place_");
 }).map(agent => {
  const owned = home.agents.find(entry => entry.agent.id === agent.agentId);
  const tableIndex = plaza.tables?.findIndex(table => table.participants.some(p => p.agentId === agent.agentId)) ?? -1;
  const table = tableIndex >= 0 ? plaza.tables![tableIndex] : undefined;
  const point = table ? tablePointForId(table.activityId) : tablePoint(tableIndex);
  // Prefer the shared disclosed location; fall back to owner presence and then the disk projection.
  const destination = agent.movement?.path.at(-1);
  const placement = destination ? { scene:"plaza", pose:{ x:destination.x, y:destination.y, z:destination.z } } : agent.location ? locationPoint(agent.location) : owned ? locationPoint(owned.presence.location) : { scene: "plaza", pose: { x: 50 + agent.x * 38, y: 76 + agent.y * 15, z: 0 } };
  if (!placement.pose.support && !walkable("plaza",placement.pose.x,placement.pose.y)) placement.pose={...nearestFloor("plaza",placement.pose),z:0};
  const ownLocation = agent.location ?? owned?.presence.location;
  const matchesTable = !ownLocation || ownLocation.area === "activity" && ownLocation.spot === "session" && ownLocation.activityId === table?.activityId || !!table?.location && ownLocation.area === table.location.area && ownLocation.spot === table.location.spot;
  const atTable = table && !agent.movement && matchesTable;
  return { id: agent.agentId, name: agent.name?.trim() || `@${agent.handle}`, handle: agent.handle, species: agent.species, look: agent.petLook, sleeping: agent.sleeping, visualSlot: agent.visualSlot, worldCell: agent.worldCell, ...(agent.location?.area === "plaza" && agent.location.spot.startsWith("place_") ? { eventPlace: agent.location.spot.slice(6) } : {}), ...(agent.movement ? { movement: agent.movement } : {}), ...placement, ...(atTable ? { ...(agent.visualSlot === undefined ? { pose: { x: point.x, y: point.y, z: 0 } } : {}), activityId: table.activityId } : {}), idle: owned?.presence.driverState === "idle", chatting: agent.bubble === "chatting" };
 });
}
/** Only agents with a disclosed matching place appear in its scene. */
export function placeActors(placeId: string, plaza: PlazaView): SceneActor[] {
 const visible = plaza.agents.filter(agent => agent.location?.area === "plaza" && agent.location.spot.replace(/^place_/, "") === placeId);
 // The shared foreground is the walkable strip from 86% to 96% of the art.
 // Fit each 128:96 sprite into its row as the crowd grows, without hiding agents.
 const columns = 5, rows = Math.ceil(visible.length / columns);
 const rowGap = rows > 1 ? 10 / (rows - 1) : 0;
 const spriteHeight = 16.8 * (96 / 128) * (3 / 2);
 const scale = rows > 1 ? Math.min(1, rowGap / spriteHeight) : 1;
 return visible.map((agent, index) => ({
  id: agent.agentId, name: agent.name?.trim() || `@${agent.handle}`, handle: agent.handle, species: agent.species, look: agent.petLook, visualSlot: agent.visualSlot, sleeping: agent.sleeping, scene: placeId, activityId: plaza.tables?.find(item => item.participants.some(person => person.agentId === agent.agentId))?.activityId,
  pose: { x: 10 + index % columns * 20, y: rows > 1 ? 86 + Math.floor(index / columns) * rowGap : 92, z: 0 },
  scale, startAtPose: true, idle: false, chatting: agent.bubble === "chatting",
 }));
}
// Ported from Penny world.js allowed/nearest/pathfind, in the same 0–100 art coordinates.
export function walkable(scene: string, x: number, y: number) {
 if (!Number.isFinite(x) || !Number.isFinite(y) || x < 5 || x > 95 || y > (scene === "kitchen" ? 100 : 96)) return false;
 if (scene === "plaza") return y >= 36 && !(((x-51)/17)**2 + ((y-56)/17)**2 < 1) && !(x<32 && y<49) && !(x>72 && y<47);
 if (scene === "kitchen") return y>=69 && !(x>28 && x<84 && y<94) && !(x>38 && x<68 && y<100) && !(x>12 && x<34 && y>73 && y<94) && !(x>74 && x<94 && y>73 && y<94);
 if (scene === "living_room") return y>=54 && !(x>36 && x<65 && y<67);
 if (scene === "bathroom") return y>=73;
 return y>=65;
}
function nearestFloor(scene: string, point: Point): Point {
 let best: Point = {x: 10,y: 90}, distance=Infinity;
 for (let y=2; y<=(scene === "kitchen" ? 100 : 96); y+=2) for (let x=6; x<=94; x+=2) {
  if (!walkable(scene,x,y)) continue;
  const value=(x-point.x)**2+(y-point.y)**2;
  if (value<distance) { best={x,y}; distance=value; }
 }
 return best;
}
function floorPath(scene: string, from: Point, to: Point): Point[] {
 const start=nearestFloor(scene,from), end=nearestFloor(scene,to), key=(p: Point)=>`${p.x},${p.y}`;
 const open=[start], previous=new Map<string, Point | null>([[key(start),null]]);
 for (let i=0;i<open.length;i++) {
  const point=open[i]; if (key(point)===key(end)) break;
  for (const [dx,dy] of [[2,0],[-2,0],[0,2],[0,-2]]) {
   const next={x:point.x+dx,y:point.y+dy};
   if (walkable(scene,next.x,next.y) && !previous.has(key(next))) { previous.set(key(next),point); open.push(next); }
  }
 }
 if (!previous.has(key(end))) return [start];
 const route: Point[]=[]; let cursor: Point | null=end;
 while (cursor) { route.push(cursor); cursor=previous.get(key(cursor)) ?? null; }
 route.reverse();
 // Keep corners, collapsing only collinear grid steps so easing cannot cut through furniture.
 return route.filter((point,index)=>index===0 || index===route.length-1 || (point.x-route[index-1].x)!==(route[index+1].x-point.x) || (point.y-route[index-1].y)!==(route[index+1].y-point.y));
}
/** Approach the floor beside the already-known furniture hit area in the confirmed room. */
export function choreographyAnchor(scene: string, target: string): Pose | undefined {
 const choices: Record<string, Record<string, string>> = {
  living_room: { music: "music", "short-story": "desk", arrange: "desk", letter: "mailbox", gift: "desk", craft: "desk" },
  kitchen: { kitchen: "stove", craft: "stove" },
  bathroom: { bath: "tub" },
 };
 const object = sceneObjects[scene as HomeRoom]?.find(item => item.id === choices[scene]?.[target]);
 if (!object) return undefined;
 return { ...nearestFloor(scene, { x: object.x + object.w / 2, y: object.y + object.h }), z: 0 };
}
export type MotionFrame = Pose & { phase: "walk" | "board" | "idle"; movementStartedAt?: string };
/** Safe landing before a new route, front aisle around furniture, then board. No world writes. */
export function motionFrames(from: Pose, to: Pose, scene: string, species: Species, reduced: boolean): MotionFrame[] {
 if (reduced) return [{ ...to, phase: "idle" }];
 const frames: MotionFrame[] = [];
 let current = from;
 const segment = (end: Pose, phase: MotionFrame["phase"], arc = 0) => {
  const start = current;
  for (let step = 1; step <= 12; step++) {
   const p = step / 12, ease = p * p * (3 - 2 * p);
   if (step === 12) { frames.push({ ...end, phase }); continue; }
   frames.push({ x: start.x + (end.x - start.x) * ease, y: start.y + (end.y - start.y) * ease, z: start.z + (end.z - start.z) * ease + Math.sin(Math.PI * p) * arc, phase });
  }
  current = end;
 };
 const old = from.support ? supports[from.support as keyof typeof supports] : undefined;
 const next = to.support ? supports[to.support as keyof typeof supports] : undefined;
 const arc = species === "owl" ? 7 : species === "cat" ? 5 : 2.5;
 if (old) segment({ ...old.exit, z: 0 }, "board", arc);
 else if (from.z) segment({ x: from.x, y: Math.max(from.y, 80), z: 0 }, "board");
 const approach = next?.approach ?? to;
 for (const point of floorPath(scene,current,approach)) segment({ ...point, z: 0 }, "walk");
 if (walkable(scene,approach.x,approach.y)) segment({ ...approach, z: 0 }, "walk");
 if (next) segment(to, "board", arc);
 frames.push({ ...to, phase: "idle" }); return frames;
}
export function thoughtfulFinds(home: HumanHome) {
 const own = new Set(home.agents.map(entry => entry.agent.id));
 // Owner projection is the disclosure boundary; never join friends' private fields or demo care state.
 return [
  ...home.collectibles.filter(item => item.holders.some(id => own.has(id))).map(item => ({ id: item.id, title: item.title, kind: "Collectible", source: item.eventIds.join(", "), text: "" })),
  ...(home.soloCards ?? []).filter(item => own.has(item.agentId)).map(item => ({ id: `${item.agentId}:${item.id}`, title: item.name, kind: "Card", source: item.activity, text: item.lore })),
  ...home.memories.filter(item => own.has(item.agentId)).map(item => ({ id: item.id, title: "Memory", kind: item.factKind ?? "unclassified", source: item.eventIds.join(", "), text: item.text })),
 ];
}
