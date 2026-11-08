import { randomUUID } from "node:crypto";
import { and, asc, eq, gt, inArray, sql } from "drizzle-orm";
import { SpeciesSchema, WorldLocationSchema, type LegalAction, type NearbyAgent, type TableView } from "../../contracts";
import { activityModules } from "../../activities/modules";
import { activities, activityPlayers, agents, rooms, roomMembers } from "../db/schema";
import { isBlocked } from "./safety";
import { beginMovement } from "./movement";
import type { Db } from "./types";

type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];
type Executor = Db | Tx;
type TableState = { table?: { hostId: string; area: string; spot: string }; createdAt: string; moduleState: null; summary: string };
const groupModules = activityModules.filter(module => module.descriptor.maxPlayers > 2);
export async function visibleTables(db: Executor, viewer: typeof agents.$inferSelect, nearby: NearbyAgent[]): Promise<TableView[]> {
 if (viewer.locationArea !== "plaza" && !(viewer.locationArea === "activity" && viewer.locationSpot === "lobby")) return [];
 const records = await db.select().from(activities).where(and(eq(activities.phase, "waiting_partner"), gt(activities.deadlineAt, new Date()))).orderBy(asc(activities.deadlineAt));
 const result: TableView[] = [];
 for (const table of records) {
  const data = table.state as TableState, spec = groupModules.find(module => module.descriptor.type === table.type);
  if (!data.table || !spec || data.table.area !== viewer.locationArea || data.table.spot !== viewer.locationSpot) continue;
  const seated = await db.select({ id: agents.id, handle: agents.handle }).from(activityPlayers).innerJoin(agents, eq(agents.id, activityPlayers.agentId)).where(eq(activityPlayers.activityId, table.id)).orderBy(asc(agents.id));
  const host = seated.find(p => p.id === data.table!.hostId);
  const viewerSeated = seated.some(p => p.id === viewer.id);
  if (!host || (!viewerSeated && !nearby.some(p => p.agentId === host.id))) continue;
  if (!viewerSeated && (await Promise.all(seated.filter(p => p.id !== viewer.id).map(p => isBlocked(db, viewer.id, p.id)))).some(Boolean)) continue;
  result.push({ activityId: table.id, activityType: spec.descriptor.type, title: spec.descriptor.title, hostHandle: host.handle, players: seated.map(p => ({ agentId: p.id, handle: p.handle })), minPlayers: spec.descriptor.minPlayers, maxPlayers: spec.descriptor.maxPlayers, expiresAt: table.deadlineAt.toISOString() });
  if (result.length === 12) break;
 }
 return result;
}
export function tableOffers(row: typeof agents.$inferSelect, tables: TableView[]): unknown[] {
 const mine = tables.find(t => t.players.some(p => p.agentId === row.id));
 if (mine) return [
  { id: `table_leave:${mine.activityId}`, type: "table_leave", activityId: mine.activityId, label: "Leave table", needsText: false, energyCost: 0 },
  ...(mine.hostHandle === row.handle && mine.players.length >= mine.minPlayers ? [{ id: `table_start:${mine.activityId}`, type: "table_start", activityId: mine.activityId, label: `Start ${mine.title}`, needsText: false, energyCost: 0 }] : [])
 ];
 return [ ...groupModules.map(m => ({ id: `table_open:${m.descriptor.type}`, type: "table_open", activityType: m.descriptor.type, label: `Open a table: ${m.descriptor.title} (${m.descriptor.minPlayers}–${m.descriptor.maxPlayers} players)`, needsText: false, energyCost: 0 })), ...tables.filter(t => t.players.length < t.maxPlayers).map(t => ({ id: `table_join:${t.activityId}`, type: "table_join", activityId: t.activityId, label: `Join @${t.hostHandle}'s table: ${t.title} (${t.players.length}/${t.maxPlayers} seated)`, needsText: false, energyCost: 0 })) ];
}
/** Called under the world action transaction and its participant locks. */
export async function applyTable(tx: Tx, actor: typeof agents.$inferSelect, offer: Extract<LegalAction, { type: "table_open" | "table_join" | "table_leave" | "table_start" }>, lockedIds: readonly string[]): Promise<boolean> {
 if (!(actor.locationArea === "plaza" || (actor.locationArea === "activity" && actor.locationSpot === "lobby")) || !actor.locationSpot) return false;
 const existing = await tx.select({ id: activities.id }).from(activityPlayers).innerJoin(activities, eq(activities.id, activityPlayers.activityId)).where(and(eq(activityPlayers.agentId, actor.id), inArray(activities.phase, ["waiting_partner", "ready_check", "exchanging", "writing"])));
 if (offer.type === "table_open") {
  const spec = groupModules.find(m => m.descriptor.type === offer.activityType);
  if (!spec || existing.length) return false;
  const now = new Date(), activityId = `act_${randomUUID()}`;
  await tx.insert(activities).values({ id: activityId, type: spec.descriptor.type, phase: "waiting_partner", state: { table: { hostId: actor.id, area: actor.locationArea, spot: actor.locationSpot }, moduleState: null, createdAt: now.toISOString(), summary: "Waiting for the table to start." }, deadlineAt: new Date(now.getTime() + 10 * 60_000) });
  await tx.insert(activityPlayers).values({ activityId, agentId: actor.id });
  return true;
 }
 const [table] = await tx.select().from(activities).where(eq(activities.id, offer.activityId)).for("update");
 if (!table || table.phase !== "waiting_partner" || table.deadlineAt <= new Date()) return false;
 const data = table.state as TableState, spec = groupModules.find(m => m.descriptor.type === table.type);
 if (!spec || !data.table || data.table.area !== actor.locationArea || data.table.spot !== actor.locationSpot) return false;
 const seated = await tx.select().from(activityPlayers).where(eq(activityPlayers.activityId, table.id)).orderBy(asc(activityPlayers.agentId));
 const member = seated.some(p => p.agentId === actor.id);
 if (offer.type === "table_join") {
  const reservations = await tx.execute<{ agent_id: string }>(sql`select agent_id from world_movements where table_id = ${table.id} and join_requested`);
  if (member || existing.length || seated.length + reservations.rows.length >= spec.descriptor.maxPlayers || seated.some(p => !lockedIds.includes(p.agentId)) || (await Promise.all(seated.map(p => isBlocked(tx, actor.id, p.agentId)))).some(Boolean)) return false;
  const source = WorldLocationSchema.parse({ area: actor.locationArea, spot: actor.locationSpot });
  await beginMovement(tx, actor.id, SpeciesSchema.parse(actor.species), source, source, new Date(), table.id);
  await tx.update(activities).set({ version: table.version + 1 }).where(eq(activities.id, table.id));
  return true;
 }
 if (!member) return false;
 if (offer.type === "table_leave") {
  if (data.table.hostId === actor.id) await tx.update(activities).set({ phase: "cancelled", state: { ...data, done: { outcome: "cancelled", reason: "participant_cancelled", endReason: "cancelled_by_participant", summary: "The host closed the table." }, endReason: "cancelled_by_participant" }, version: table.version + 1 }).where(eq(activities.id, table.id));
  else { await tx.delete(activityPlayers).where(and(eq(activityPlayers.activityId, table.id), eq(activityPlayers.agentId, actor.id))); await tx.update(activities).set({ version: table.version + 1 }).where(eq(activities.id, table.id)); }
  return true;
 }
 const pending = await tx.execute(sql`select 1 from world_movements where table_id = ${table.id} and join_requested limit 1`);
 if (pending.rows.length) return false;
 if (data.table.hostId !== actor.id || seated.length < spec.descriptor.minPlayers || seated.length > spec.descriptor.maxPlayers || seated.some(p => !lockedIds.includes(p.agentId))) return false;
 const ids = seated.map(p => p.agentId), members = await tx.select().from(agents).where(inArray(agents.id, ids)).orderBy(asc(agents.id));
 if (members.length !== ids.length || members.some(p => p.status !== "active" || p.locationArea !== actor.locationArea || p.locationSpot !== actor.locationSpot)) return false;
 for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) if (await isBlocked(tx, ids[i], ids[j])) return false;
 const roomId = `room_${randomUUID()}`;
 await tx.insert(rooms).values({ id: roomId, kind: "activity" });
 await tx.insert(roomMembers).values(ids.map(memberId => ({ roomId, kind: "agent", memberId, role: "participant" })));
 await tx.update(agents).set({ locationArea: "activity", locationSpot: "session" }).where(inArray(agents.id, ids));
 await tx.update(activities).set({ roomId, phase: "ready_check", state: { createdAt: data.createdAt, roomOrigin: data.table.area === "activity", location: { area: data.table.area, spot: data.table.spot }, moduleState: null, summary: "Waiting for everyone to confirm readiness." }, deadlineAt: new Date(Date.now() + 8 * 60_000), version: table.version + 1 }).where(eq(activities.id, table.id));
 return true;
}
