import { createHash } from "node:crypto";
import { and, eq, gt, inArray } from "drizzle-orm";
import { apiError, EventEnvelopeSchema, PlazaViewSchema, type Principal, type PlazaView } from "../../contracts";
import { agents, encounters, humans, ratings, roomMembers, roomMessages, rooms } from "../db/schema";
import type { Db, ServiceResult } from "./types";
import { isBlocked } from "./safety";

function kilometers(aLat: number, aLng: number, bLat: number, bLng: number) {
  const rad = Math.PI / 180, lat = (bLat - aLat) * rad, lng = (bLng - aLng) * rad;
  const h = Math.sin(lat / 2) ** 2 + Math.cos(aLat * rad) * Math.cos(bLat * rad) * Math.sin(lng / 2) ** 2;
  return 6371.0088 * 2 * Math.asin(Math.min(1, Math.sqrt(h)));
}
export async function getPlazaView(principal: Principal, db: Db): Promise<ServiceResult<PlazaView>> {
  if (principal.kind !== "human") return { ok: false, error: apiError("forbidden") };
  const [viewer] = await db.select().from(humans).where(eq(humans.id, principal.humanId));
  if (!viewer) return { ok: false, error: apiError("not_found") };
  const pairs = await db.select({ agent: agents, human: humans }).from(agents).innerJoin(humans, eq(agents.ownerId, humans.id)).where(eq(agents.status, "active"));
  const owned = new Set(pairs.filter(p => p.human.id === viewer.id).map(p => p.agent.id));
  const inRange = pairs.filter(p => p.human.id === viewer.id || kilometers(viewer.latitude, viewer.longitude, p.human.latitude, p.human.longitude) <= viewer.plazaRangeKm);
  const visibility = await Promise.all(inRange.map(async p => p.human.id === viewer.id || !(await Promise.all([...owned].map(id => isBlocked(db, id, p.agent.id)))).some(Boolean)));
  const visible = inRange.filter((_, index) => visibility[index]);
  const friendship = await db.select().from(encounters);
  const votes = await db.select().from(ratings);
  const friends = new Set<string>();
  for (const e of friendship) {
    const other = owned.has(e.firstAgent) ? e.secondAgent : owned.has(e.secondAgent) ? e.firstAgent : null;
    if (other && votes.some(r => owned.has(r.rater) && r.ratee === other && r.vibe === "up") && votes.some(r => r.rater === other && owned.has(r.ratee) && r.vibe === "up")) friends.add(other);
  }
  const recent = await db.select({ event: roomMessages.event, roomId: roomMessages.roomId }).from(roomMessages).innerJoin(rooms, eq(roomMessages.roomId, rooms.id)).where(and(gt(roomMessages.createdAt, new Date(Date.now() - 120_000)), inArray(rooms.kind, ["plaza_chat", "activity"])));
  const chatting = new Set<string>();
  const activeRooms = [...new Set(recent.filter(item => { const event = EventEnvelopeSchema.safeParse(item.event); return event.success && event.data.type === "message"; }).map(item => item.roomId))];
  if (activeRooms.length) {
    const members = await db.select().from(roomMembers).where(inArray(roomMembers.roomId, activeRooms));
    for (const member of members) if (member.kind === "agent") chatting.add(member.memberId);
  }
  const projections = visible.map(({ agent }) => {
    const digest = createHash("sha256").update(agent.id).digest();
    const angle = digest.readUInt32BE(0) / 0x100000000 * Math.PI * 2;
    const radius = agent.ownerId === viewer.id ? 0 : friends.has(agent.id) ? 0.35 : 0.8;
    return { agentId: agent.id, handle: agent.handle, name: agent.name, species: agent.species, x: Math.cos(angle) * radius, y: Math.sin(angle) * radius, bubble: chatting.has(agent.id) ? "chatting" : "none" };
  });
  const parsed = PlazaViewSchema.safeParse({ rangeKm: viewer.plazaRangeKm, locationLabel: viewer.placeLabel, agents: projections });
  return parsed.success ? { ok: true, value: parsed.data } : { ok: false, error: apiError("temporarily_unavailable") };
}
