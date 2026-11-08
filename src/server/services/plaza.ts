import { reconcileSceneSlots, sceneSpotKey } from "./scene-slots";
import { movementDetailsFor, settleDueMovements } from "./movement";
import { createHash } from "node:crypto";
import { activityModules } from "../../activities/modules";
import { and, desc, eq, gt, inArray, or, sql } from "drizzle-orm";
import { apiError, EventEnvelopeSchema, PlazaViewSchema, WorldLocationSchema, type Principal, type PlazaView } from "../../contracts";
import { places } from "../../content/world/registry";
import { actionRequests, activities, activityPlayers, agents, humans, outings, roomMembers, roomMessages, rooms, soloSessions } from "../db/schema";
import type { Db, ServiceResult } from "./types";
import { anchorFor, mutuallyVisible, shuffleKey, type DiscoveryAnchor } from "./discovery";
import { blocks } from "../db/schema/home-extra";
import { detectOutgoing } from "../safety/detector";
import { sleepingAtHome } from "./energy";

import { friendships } from "./friendship";

export async function getPlazaView(principal: Principal, db: Db, options: { readOnly?: boolean; visualSlots?: boolean } = {}): Promise<ServiceResult<PlazaView>> {
  if (principal.kind !== "human") return { ok: false, error: apiError("forbidden") };
  if (!options?.readOnly) await settleDueMovements(db);
  const [viewer] = await db.select().from(humans).where(eq(humans.id, principal.humanId));
  if (!viewer) return { ok: false, error: apiError("not_found") };
  const [pairs, ownedRows, relevantBlocks, relations, groups, recent] = await Promise.all([
    db.select({ agent: agents, human: humans, appearance: sql<{ id: string; area: string; spot: string; at: string }[]>`coalesce((select json_agg(json_build_object('id', e.id, 'area', e.area, 'spot', e.spot, 'at', e.created_at) order by e.created_at desc) from appearance_events e where e.agent_id = ${agents.id} and e.created_at > now() - interval '30 seconds'), '[]'::json)` }).from(agents).innerJoin(humans, eq(agents.ownerId, humans.id)).where(eq(agents.status, "active")),
    db.select({ id: agents.id }).from(agents).where(eq(agents.ownerId, viewer.id)),
    // Any reverse block must target an agent owned by the viewer, including inactive agents.
    db.select({ block: blocks, targetOwner: agents.ownerId }).from(blocks).innerJoin(agents, eq(blocks.targetAgentId, agents.id)).where(or(eq(blocks.ownerId, viewer.id), eq(agents.ownerId, viewer.id))),
    friendships(db),
    db.select({ id: activities.id, type: activities.type, roomId: activities.roomId, state: activities.state }).from(activities).where(and(inArray(activities.type, activityModules.filter(module => module.descriptor.maxPlayers > 1).map(module => module.descriptor.type)), inArray(activities.phase, ["waiting_partner", "ready_check", "exchanging", "writing"]), gt(activities.deadlineAt, new Date()))),
    db.select({ event: roomMessages.event, roomId: roomMessages.roomId }).from(roomMessages).innerJoin(rooms, eq(roomMessages.roomId, rooms.id)).where(and(gt(roomMessages.createdAt, new Date(Date.now() - 120_000)), inArray(rooms.kind, ["plaza_chat", "activity"]))),
  ]);
  const away = await db.select().from(soloSessions).where(sql`${soloSessions.activity} like 'quest:%'`);
  const awayIds = new Set(away.map(session => session.agentId));
  const owned = new Set(ownedRows.map(p => p.id));
  const candidateIds = pairs.map(p => p.agent.id);
  const trips = candidateIds.length ? await db.select({ id: outings.id, agentId: outings.agentId, startedAt: outings.startedAt, deadlineAt: outings.deadlineAt, endedAt: outings.endedAt }).from(outings).where(inArray(outings.agentId, candidateIds)).orderBy(desc(outings.startedAt)) : [];
  const now = new Date();
  const activeTrips = new Map<string, string>();
  for (const trip of trips) if (!activeTrips.has(trip.agentId) && !trip.endedAt && trip.deadlineAt > now) activeTrips.set(trip.agentId, trip.id);
  const legacy = pairs.filter(p => p.human.locationSet && !trips.some(t => t.agentId === p.agent.id) && p.agent.locationArea === "plaza");
  const anchorIds = [...activeTrips.values(), ...legacy.map(p => `legacy:${p.agent.id}`)];
  const snapshots = anchorIds.length ? await db.select({ actorId: actionRequests.actorId, receipt: actionRequests.receipt }).from(actionRequests).where(and(eq(actionRequests.actorKind, "discovery_anchor"), eq(actionRequests.idempotencyKey, "snapshot"), inArray(actionRequests.actorId, anchorIds))) : [];
  const coarseAnchor = (value: DiscoveryAnchor): DiscoveryAnchor => ({ ...value, latitude: Math.round(value.latitude * 10) / 10, longitude: Math.round(value.longitude * 10) / 10 });
  const snapshotMap = new Map(snapshots.map(row => [row.actorId, row.receipt ? coarseAnchor(row.receipt as DiscoveryAnchor) : undefined]));
  const missingLegacy = legacy.filter(p => !snapshotMap.has(`legacy:${p.agent.id}`));
  if (missingLegacy.length && !options?.readOnly) {
    await db.insert(actionRequests).values(missingLegacy.map(p => ({ actorKind: "discovery_anchor", actorId: `legacy:${p.agent.id}`, idempotencyKey: "snapshot", requestHash: "v1", status: "completed", receipt: anchorFor(p.human) }))).onConflictDoNothing();
    const created = await db.select({ actorId: actionRequests.actorId, receipt: actionRequests.receipt }).from(actionRequests).where(and(eq(actionRequests.actorKind, "discovery_anchor"), eq(actionRequests.idempotencyKey, "snapshot"), inArray(actionRequests.actorId, missingLegacy.map(p => `legacy:${p.agent.id}`))));
    for (const row of created) snapshotMap.set(row.actorId, row.receipt ? coarseAnchor(row.receipt as DiscoveryAnchor) : undefined);
  }
  const anchors = new Map<string, DiscoveryAnchor>();
  for (const pair of pairs) {
    if (!pair.human.locationSet) continue;
    const trip = activeTrips.get(pair.agent.id);
    const legacyId = legacy.some(p => p.agent.id === pair.agent.id) ? `legacy:${pair.agent.id}` : undefined;
    const value = snapshotMap.get(trip ?? legacyId ?? "");
    if (value && (legacyId || (Number.isFinite(value.latitude) && Number.isFinite(value.longitude) && [0.5, 5, 50, 500].includes(value.rangeKm)))) anchors.set(pair.agent.id, value);
  }
  const viewerAnchors = pairs.filter(p => p.human.id === viewer.id).map(p => anchors.get(p.agent.id)).filter(a => a !== undefined);
  const visible = pairs.filter(p => !awayIds.has(p.agent.id) && (p.human.id === viewer.id || (!relevantBlocks.some(({ block, targetOwner }) => (block.ownerId === viewer.id && (block.targetAgentId === p.agent.id || (block.scope === "owner" && targetOwner === p.human.id))) || (block.ownerId === p.human.id && (owned.has(block.targetAgentId) || (block.scope === "owner" && targetOwner === viewer.id)))) && !!anchors.get(p.agent.id) && viewerAnchors.some(a => mutuallyVisible(a, anchors.get(p.agent.id)!)))));
  const friends = new Set<string>();
  for (const relation of relations) if (relation.stars > 0 && relation.agentIds.some(id => owned.has(id))) for (const id of relation.agentIds) if (!owned.has(id)) friends.add(id);
  const chatting = new Set<string>();
  const activeRooms = [...new Set(recent.filter(item => { const event = EventEnvelopeSchema.safeParse(item.event); return event.success && event.data.type === "message"; }).map(item => item.roomId))];
  if (activeRooms.length) {
    const members = await db.select().from(roomMembers).where(inArray(roomMembers.roomId, activeRooms));
    for (const member of members) if (member.kind === "agent") chatting.add(member.memberId);
  }
  visible.sort((a, b) => Number(friends.has(b.agent.id)) - Number(friends.has(a.agent.id)) || shuffleKey(viewer.id, a.agent.id).localeCompare(shuffleKey(viewer.id, b.agent.id)));
  const groupMembers = groups.length ? await db.select({ activityId: activityPlayers.activityId, agentId: agents.id, handle: agents.handle }).from(activityPlayers).innerJoin(agents, eq(agents.id, activityPlayers.agentId)).where(inArray(activityPlayers.activityId, groups.map(group => group.id))) : [];
  const visibleAgentIds = new Set(visible.map(p => p.agent.id));
  const authorizedGroups = groups.filter(group => { const members = groupMembers.filter(m => m.activityId === group.id); return members.length > 0 && members.every(m => visibleAgentIds.has(m.agentId)); });
  const [movements, slots] = await Promise.all([movementDetailsFor(db, visible.map(({ agent }) => agent.id)), options.visualSlots ? reconcileSceneSlots(db) : Promise.resolve(new Map<string, { spot: string; slot: number; worldCell: number }>())]);
  const familySizes = new Map<string, number>();
  for (const { agent } of pairs) familySizes.set(agent.ownerId, (familySizes.get(agent.ownerId) ?? 0) + 1);
  const projections = visible.map(({ agent, human }) => {
    const digest = createHash("sha256").update(agent.id).digest();
    const angle = digest.readUInt32BE(0) / 0x100000000 * Math.PI * 2;
    const radius = agent.ownerId === viewer.id ? 0 : friends.has(agent.id) ? 0.35 : 0.8;
    // Plaza spots are shared landmarks; a small stable offset prevents overlap.
    const spots: Record<string, [number, number]> = { fountain: [0, 0], bench: [-0.4, -0.45], garden: [0.48, -0.35], notice_board: [0.35, 0.48] };
    const spot = agent.locationArea === "plaza" ? spots[agent.locationSpot ?? ""] : undefined;
    const x = spot ? spot[0] + Math.cos(angle) * 0.12 : Math.cos(angle) * radius;
    const y = spot ? spot[1] + Math.sin(angle) * 0.12 : Math.sin(angle) * radius;
    // Never expose a different owner's private home, or a session with hidden participants.
    const group = authorizedGroups.find(g => g.roomId && groupMembers.some(m => m.activityId === g.id && m.agentId === agent.id));
    const publicSpot = agent.locationArea === "plaza" && agent.locationSpot && (places.some(place => `place_${place.id}` === agent.locationSpot) || ["fountain", "bench", "garden", "notice_board", "willow_lake", "star_hill", "library_corner", "seed_garden", "gate_indoor", "gate_outdoor"].includes(agent.locationSpot));
    const candidate = publicSpot ? { area: "plaza", spot: agent.locationSpot } : agent.locationArea === "activity" && agent.locationSpot === "lobby" ? { area: "activity", spot: "lobby" } : agent.locationArea === "activity" && agent.locationSpot === "session" && group?.roomId ? { area: "activity", spot: "session", activityId: group.id, roomId: group.roomId } : undefined;
    const location = WorldLocationSchema.safeParse(candidate);
    const travel = movements.get(agent.id);
    // Internal movements between another owner's home rooms remain private.
    const discloseTravel = travel && (agent.ownerId === viewer.id || agent.locationArea !== "home" || travel.destination.area !== "home");
    const slotLocation = discloseTravel ? travel.destination : location.success ? location.data : undefined;
    const assignment = slots.get(agent.id);
    return { ...(location.success ? { location: location.data } : {}), ...(discloseTravel ? { movement: travel.movement } : {}), ...(slotLocation && assignment && assignment.spot === sceneSpotKey(slotLocation.area, slotLocation.spot) ? { visualSlot: assignment.slot, worldCell: assignment.worldCell } : {}), agentId: agent.id, handle: agent.handle, name: detectOutgoing(agent.name).tier === "allow" ? agent.name : agent.handle, species: agent.species, petLook: agent.petLook, sleeping: sleepingAtHome(agent), ...(human.householdPublic && (familySizes.get(agent.ownerId) ?? 0) > 1 ? { familyTag: true as const } : {}), ...(agent.locationArea === "plaza" && agent.locationSpot === "place_dressing_room" ? { locationSpot: "place_dressing_room" as const } : {}), x, y, bubble: chatting.has(agent.id) ? "chatting" : "none" };
  });
  const tables = [];
  for (const group of authorizedGroups) {
    const members = groupMembers.filter(member => member.activityId === group.id).map(({ agentId, handle }) => ({ agentId, handle }));
    const descriptor = activityModules.find(module => module.descriptor.type === group.type)?.descriptor;
    const state = group.state as { table?: { area?: string; spot?: string }; location?: { area?: string; spot?: string } };
    const anchor = state.table ?? state.location;
    const parsedLocation = WorldLocationSchema.safeParse(anchor ? { area: anchor.area, spot: anchor.spot } : undefined);
    const location = parsedLocation.success && parsedLocation.data.area !== "home" ? parsedLocation.data : undefined;
    if (descriptor) tables.push({ activityId: group.id, activityType: descriptor.type, title: descriptor.title, ...(location ? { location } : {}), participants: members });
    if (tables.length === 12) break;
  }
  const appearance = visible.flatMap(({ agent, appearance: events }) => { const actor = projections.find(p => p.agentId === agent.id); return actor ? events.map(event => ({ id: event.id, agentId: actor.agentId, name: actor.name, area: event.area, spot: event.spot, at: new Date(event.at).toISOString() })) : []; }).sort((a, b) => b.at.localeCompare(a.at)).slice(0, 20);
  const parsed = PlazaViewSchema.safeParse({ ...(appearance.length ? { appearanceEvents: appearance } : {}), rangeKm: viewer.plazaRangeKm, locationLabel: viewer.placeLabel, agents: projections, ...(tables.length ? { tables } : {}) });
  return parsed.success ? { ok: true, value: parsed.data } : { ok: false, error: apiError("temporarily_unavailable") };
}
