import type { HumanHome, PlazaView, Species, WorldLocation } from "../../contracts";
import places from "../../content/world/places.json";

export const PENNY_ART = "/assets/penny-demo/assets/";
export type HomeRoom = "living_room" | "kitchen" | "bathroom";
export type Point = { x: number; y: number };
export type Pose = Point & { z: number; support?: string };
export type SceneActor = { id: string; name: string; species: Species; scene: string; pose: Pose; idle: boolean; chatting?: boolean; activityId?: string };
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
// The preview has only these species; other species keep their truthful existing avatar.
export function spriteSkin(species: Species, id: string) {
 const variants = species === "dog" ? [0, 1, 2] : species === "cat" ? [3, 4, 5] : species === "owl" ? [6, 7, 8] : null;
 if (!variants) return null;
 return variants[Array.from(id).reduce((sum, c) => sum + c.charCodeAt(0), 0) % variants.length];
}
export function homeActors(home: HumanHome): SceneActor[] {
 const occupied = new Set<string>();
 return home.agents.flatMap(({ agent, presence }) => {
  const location = presence.location;
  if (location.area !== "home" || location.homeOf !== home.human.id) return [];
  const candidates = location.spot === "living_room" ? ["sofa"] as const : location.spot === "kitchen" ? ["left", "right"] as const : [];
  const seat = candidates.find(id => !occupied.has(id)); if (seat) occupied.add(seat);
  // Seating is presentation within the reported room, never a simulated action or reward.
  const pose = seat ? supportedPose(seat) : { x: 18 + occupied.size * 8, y: 85, z: 0 };
  return [{ id: agent.id, name: agent.name, species: agent.species, scene: location.spot, pose, idle: presence.driverState === "idle" }];
 });
}
export function placePoint(id: string): Point | undefined {
 const index = places.findIndex(place => place.id === id);
 if (index < 0) return undefined;
 // Registry order provides stable, responsive landmark positions; no new place IDs.
 return { x: 9 + index % 5 * 20, y: 12 + Math.floor(index / 5) * 19 };
}
export function locationPoint(location: WorldLocation): { scene: string; pose: Pose } {
 if (location.area === "home") return { scene: "plaza", pose: { x: 8, y: 91, z: 0 } };
 if (location.area === "activity") return { scene: "plaza", pose: { x: 90, y: 88, z: 0 } };
 const spot = location.spot.replace(/^place_/, "");
 if (spot === "bench") return { scene: "plaza", pose: supportedPose("bench") };
 const point = placePoint(spot) ?? ({ fountain: { x: 48, y: 78 }, garden: { x: 82, y: 76 }, notice_board: { x: 82, y: 50 }, gate_indoor: { x: 80, y: 24 }, gate_outdoor: { x: 20, y: 24 } } as Record<string, Point>)[spot];
 return { scene: "plaza", pose: { ...(point ?? { x: 48, y: 82 }), z: 0 } };
}
export function tablePoint(index: number): Point { return { x: 18 + index % 4 * 21, y: 72 + Math.floor(index / 4) * 10 }; }
export function plazaActors(plaza: PlazaView, home: HumanHome): SceneActor[] {
 return plaza.agents.map(agent => {
  const owned = home.agents.find(entry => entry.agent.id === agent.agentId);
  const tableIndex = plaza.tables?.findIndex(table => table.participants.some(p => p.agentId === agent.agentId)) ?? -1;
  const table = tableIndex >= 0 ? plaza.tables![tableIndex] : undefined;
  const seat = table?.participants.findIndex(p => p.agentId === agent.agentId) ?? 0;
  const angle = 2 * Math.PI * seat / (table?.participants.length ?? 1);
  const point = tablePoint(tableIndex);
  // Exact own presence beats disk layout; other agents use only disclosed coordinates/table membership.
  const placement = owned ? locationPoint(owned.presence.location) : { scene: "plaza", pose: { x: 50 + agent.x * 38, y: 76 + agent.y * 15, z: 0 } };
  const atTable = table && (!owned || owned.presence.location.area === "activity" && owned.presence.location.spot === "session" && owned.presence.location.activityId === table.activityId);
  return { id: agent.agentId, name: `@${agent.handle}`, species: agent.species, ...placement, ...(atTable ? { pose: { x: point.x + Math.cos(angle) * 7, y: point.y + Math.sin(angle) * 5, z: 0 }, activityId: table.activityId } : {}), idle: owned?.presence.driverState === "idle", chatting: agent.bubble === "chatting" };
 });
}
export type MotionFrame = Pose & { phase: "walk" | "board" | "idle" };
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
 const aisle = scene === "kitchen" ? 96 : scene === "living_room" ? 80 : scene === "plaza" ? 85 : 90;
 segment({ x: current.x, y: aisle, z: 0 }, "walk");
 segment({ x: approach.x, y: aisle, z: 0 }, "walk");
 segment({ ...approach, z: 0 }, "walk");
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
