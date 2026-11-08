import { arcadeModules } from "../../activities/arcade";
import { cocreateModules } from "../../activities/cocreate";
import { and, asc, eq, gt, inArray, sql } from "drizzle-orm";
import { ChoreographyEventSchema, EventEnvelopeSchema, type ChoreographyEvent, type LegalAction, type PlazaView, type Principal } from "../../contracts";
import { activities, activityPlayers, agents, choreographyEvents, humans, roomMessages, rooms } from "../db/schema";
import { getPlazaView } from "./plaza";
import type { Db } from "./types";

type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];
type Room = ChoreographyEvent["room"];

function publicCueVisible(view: PlazaView, actorId: string, action: ChoreographyEvent["action"], room: string) {
 const actor = view.agents.find(agent => agent.agentId === actorId);
 if (!actor) return false;
 if (action === "say") return actor.bubble === "chatting" && (room === "plaza" || room.startsWith("place:") && actor.location?.area === "plaza" && actor.location.spot === `place_${room.slice("place:".length)}`);
 return action === "activity_move" && !!view.tables?.some(table => `activity:${table.activityId}` === room && table.participants.some(person => person.agentId === actorId));
}

async function activityConsent(db: Db | Tx, activityId: string) {
 const consents = await db.select({ allowed: humans.spectatorLinesAllowed }).from(activityPlayers).innerJoin(agents, eq(agents.id, activityPlayers.agentId)).innerJoin(humans, eq(humans.id, agents.ownerId)).where(eq(activityPlayers.activityId, activityId));
 return consents.length > 0 && consents.every(item => item.allowed);
}

/** Counters are transactionally incremented; delivery cursor and room sequence never expose other viewers' counts. */
async function next(tx: Tx, key: string): Promise<string> {
 const result = await tx.execute<{ version: string }>(sql`insert into live_versions(key, version) values (${key}, '1') on conflict (key) do update set version = (live_versions.version::bigint + 1)::text returning version`);
 return result.rows[0].version;
}

/** Called once on successful, newly accepted action, in the action transaction. */
export async function recordChoreography(tx: Tx, actorId: string, ownerId: string, action: LegalAction | { type: "craft" | "gift" | "inventory_move" | "equip" | "unequip" | "use_item" | "purchase" }, actorArea: string, actorSpot: string | null, createdEventIds: string[] = []) {
 const activityId = "activityId" in action ? action.activityId : undefined;
 const room: Room = actorArea === "home" ? `home:${["living_room", "kitchen", "bathroom"].includes(actorSpot ?? "") ? actorSpot : "living_room"}` : activityId ? `activity:${activityId}` : actorArea === "activity" ? "activity:lobby" : actorSpot?.startsWith("place_") ? `place:${actorSpot.slice(6)}` : "plaza";
 let activity: ChoreographyEvent["activity"];
 if (action.type === "craft" || action.type === "gift") activity = action.type;
 if (action.type === "solo_start" || action.type === "solo_step") activity = action.activity;
 if (action.type === "activity_move") {
  const [row] = await tx.select({ type: activities.type }).from(activities).where(eq(activities.id, action.activityId));
  activity = arcadeModules.some(module => module.descriptor.type === row?.type) ? "arcade" : cocreateModules.some(module => module.descriptor.type === row?.type) ? "cocreate" : "other";
 }
 const time = new Date().toISOString();
 const recipients = new Set([ownerId]);
 const publicRoom: Room = action.type === "say" ? actorArea === "plaza" && actorSpot?.startsWith("place_") ? `place:${actorSpot.slice(6)}` : "plaza" : room;
 let publicAction = false;
 if (action.type === "say" && createdEventIds.length) {
  const messages = await tx.select({ event: roomMessages.event, kind: rooms.kind }).from(roomMessages).innerJoin(rooms, eq(roomMessages.roomId, rooms.id)).where(inArray(roomMessages.id, createdEventIds));
  publicAction = messages.some(({ event, kind }) => { const parsed = EventEnvelopeSchema.safeParse(event); return ["plaza_chat", "activity"].includes(kind) && parsed.success && parsed.data.type === "message" && parsed.data.actor.kind === "agent" && parsed.data.actor.id === actorId && parsed.data.audience.kind === "room"; });
 }
 if (action.type === "activity_move" && (activity === "arcade" || activity === "cocreate")) {
  publicAction = await activityConsent(tx, action.activityId);
 }
 // A public cue may disclose only a status already present in the viewer's authorized Plaza projection.
 // Capture visibility at action time, then check again when replaying so later blocks take effect.
 if (publicAction && actorArea !== "home") {
  const viewers = await tx.selectDistinct({ id: humans.id }).from(humans).innerJoin(agents, eq(agents.ownerId, humans.id)).where(eq(agents.status, "active"));
  for (const viewer of viewers) {
   if (viewer.id === ownerId) continue;
   const view = await getPlazaView({ kind: "human", humanId: viewer.id }, tx as unknown as Db, { readOnly: true });
   if (view.ok && publicCueVisible(view.value, actorId, action.type, publicRoom)) recipients.add(viewer.id);
  }
 }
 for (const viewerId of [...recipients].sort()) {
  const isPublic = viewerId !== ownerId;
  const eventRoom: Room = isPublic ? publicRoom : room;
  const cursor = await next(tx, `choreography:cursor:${viewerId}`);
  const seq = await next(tx, `choreography:room:${viewerId}:${eventRoom}`);
  const cue = ChoreographyEventSchema.parse({ cursor, room: eventRoom, seq, at: time, actorId, action: action.type, ...(activity && (!isPublic || activity === "arcade" || activity === "cocreate") ? { activity } : {}), ...(!isPublic && action.type === "solo_step" ? { step: action.step, choice: action.choice } : {}), ...(!isPublic && action.type === "respond" ? { decision: action.decision } : {}), public: isPublic });
  await tx.insert(choreographyEvents).values({ viewerId, cursor: BigInt(cursor), room: eventRoom, seq: BigInt(seq), actorId, at: new Date(time), cue });
  await tx.execute(sql`select pg_notify('asw_live', ${`choreography:${viewerId}`})`);
 }
}

/** Read only rows granted at occurrence, and revoke public delivery if current visibility has changed. */
export async function choreographyAfter(db: Db, principal: Extract<Principal, { kind: "human" }>, after: bigint) {
 const rows = await db.select().from(choreographyEvents).where(and(eq(choreographyEvents.viewerId, principal.humanId), gt(choreographyEvents.cursor, after))).orderBy(asc(choreographyEvents.cursor)).limit(100);
 const parsed = rows.map(row => ChoreographyEventSchema.parse(row.cue));
 let view: PlazaView | undefined;
 if (parsed.some(cue => cue.public)) {
  const current = await getPlazaView(principal, db);
  if (!current.ok) throw Error("Public choreography visibility unavailable");
  view = current.value;
 }
 const activityIds = [...new Set(parsed.filter(cue => cue.public && cue.action === "activity_move" && cue.room.startsWith("activity:")).map(cue => cue.room.slice("activity:".length)))];
 const consent = new Map(await Promise.all(activityIds.map(async id => [id, await activityConsent(db, id)] as const)));
 return { last: rows.at(-1)?.cursor ?? after, events: parsed.filter(cue => !cue.public || !!view && publicCueVisible(view, cue.actorId, cue.action, cue.room) && (cue.action !== "activity_move" || consent.get(cue.room.slice("activity:".length)) === true)) };
}
export async function choreographyHead(db: Db, viewerId: string) {
 const result = await db.execute<{ cursor: string }>(sql`select coalesce(max(cursor), 0)::text as cursor from choreography_events where viewer_id = ${viewerId}`);
 return BigInt(result.rows[0].cursor);
}
