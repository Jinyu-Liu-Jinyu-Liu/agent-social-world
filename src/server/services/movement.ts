import { and, eq, inArray, sql } from "drizzle-orm";
import { after } from "next/server";
import { MovementSchema, WorldLocationSchema, type Movement, type Species, type WorldLocation } from "../../contracts";
import { locationPoint, motionFrames, tablePointForId, type Pose } from "../../components/human/world-scene";
import { movementAt } from "../../lib/realtime/movement";
import { activities, activityPlayers, agents } from "../db/schema";
import { activityModules } from "../../activities/modules";
import { isBlocked } from "./safety";
import { closeOuting } from "./outings";
import { recordFirstPlace } from "./daily-progress";
import type { Db } from "./types";

type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];
type Executor = Db | Tx;
type Row = { agent_id: string; started_at: Date | string; ends_at: Date | string; path: unknown; destination: unknown; table_id: string | null; join_requested: boolean };
const scheduled = new WeakMap<Db, Map<string, ReturnType<typeof setTimeout>>>();
const iso = (value: Date | string) => new Date(value).toISOString();
const parse = (row: Row) => MovementSchema.parse({ startedAt: iso(row.started_at), endsAt: iso(row.ends_at), path: row.path });

/** Server fixes route and timing at acceptance. Six-frame samples preserve Penny's corners and hops. */
export function planMovement(from: Pose, to: Pose, species: Species, now: Date): Movement {
 const frames = motionFrames(from, to, "plaza", species, false);
 const path = [{ ...from, phase: "walk" as const }, ...frames.filter((_, i) => (i + 1) % 6 === 0 || i === frames.length - 1)];
 // Penny's renderer advances one precomputed frame every 25 ms.
 return MovementSchema.parse({ startedAt: now.toISOString(), endsAt: new Date(now.getTime() + Math.max(25, frames.length * 25)).toISOString(), path });
}

export async function movementDetailsFor(db: Executor, ids: string[]) {
 if (!ids.length) return new Map<string, { movement: Movement; destination: WorldLocation }>();
 const rows = await db.execute<Row>(sql`select * from world_movements where agent_id in (${sql.join(ids.map(id => sql`${id}`), sql`, `)})`);
 return new Map(rows.rows.map(row => [row.agent_id, { movement: parse(row), destination: WorldLocationSchema.parse(row.destination) }]));
}
export async function movementsFor(db: Executor, ids: string[]): Promise<Map<string, Movement>> {
 const rows = await movementDetailsFor(db, ids);
 return new Map([...rows].map(([id, value]) => [id, value.movement]));
}

/** Caller holds the agent row lock and writes the action receipt in this transaction. */
export async function beginMovement(tx: Tx, agentId: string, species: Species, source: WorldLocation, destination: WorldLocation, now: Date, tableId?: string) {
 const [existing] = (await tx.execute<Row>(sql`select * from world_movements where agent_id = ${agentId} for update`)).rows;
 const from = existing ? movementAt(parse(existing), now.getTime()) : locationPoint(source).pose;
 const target = tableId ? { ...tablePointForId(tableId), z: 0 } : locationPoint(destination).pose;
 const move = planMovement(from, target, species, now);
 await tx.execute(sql`delete from world_movement_results where agent_id = ${agentId}`);
 await tx.execute(sql`insert into world_movements(agent_id, started_at, ends_at, destination, path, table_id, join_requested) values (${agentId}, ${move.startedAt}::timestamptz, ${move.endsAt}::timestamptz, ${JSON.stringify(destination)}::jsonb, ${JSON.stringify(move.path)}::jsonb, ${tableId ?? null}, ${!!tableId}) on conflict (agent_id) do update set started_at = excluded.started_at, ends_at = excluded.ends_at, destination = excluded.destination, path = excluded.path, table_id = excluded.table_id, join_requested = excluded.join_requested`);
 return move;
}

/** Idempotent lazy recovery; locks agents before moves, matching the action lock order. */
export async function settleDueMovements(db: Db, only?: string, now = new Date()) {
 const rows = await db.execute<{ agent_id: string }>(only ? sql`select agent_id from world_movements where agent_id = ${only} and ends_at <= ${now} order by agent_id` : sql`select agent_id from world_movements where ends_at <= ${now} order by agent_id limit 100`);
 for (const { agent_id: id } of rows.rows) await db.transaction(async tx => {
  const [agent] = await tx.select().from(agents).where(eq(agents.id, id)).for("update");
  if (!agent) return;
  const [move] = (await tx.execute<Row>(sql`select * from world_movements where agent_id = ${id} and ends_at <= ${now} for update`)).rows;
  if (!move) return;
  if (agent.status !== "active") { await tx.execute(sql`delete from world_movements where agent_id = ${id}`); return; }
  if (move.join_requested) {
   const [table] = move.table_id ? await tx.select().from(activities).where(eq(activities.id, move.table_id)).for("update") : [];
   const spec = table && activityModules.find(module => module.descriptor.type === table.type);
   const state = table?.state as { table?: { area: string; spot: string } } | undefined;
   const seated = table ? await tx.select().from(activityPlayers).where(eq(activityPlayers.activityId, table.id)) : [];
   const activeMembership = await tx.select({ id: activityPlayers.activityId }).from(activityPlayers).innerJoin(activities, eq(activityPlayers.activityId, activities.id)).where(and(eq(activityPlayers.agentId, id), inArray(activities.phase, ["waiting_partner", "ready_check", "exchanging", "writing"])));
   const permitted = activeMembership.length === 0 && !!table && !!spec && table.phase === "waiting_partner" && table.deadlineAt > now && agent.status === "active" && state?.table?.area === agent.locationArea && state.table.spot === agent.locationSpot && seated.length < spec.descriptor.maxPlayers && !seated.some(p => p.agentId === id) && !(await Promise.all(seated.map(p => isBlocked(tx, id, p.agentId)))).some(Boolean);
   if (permitted && table) {
    await tx.insert(activityPlayers).values({ activityId: table.id, agentId: id });
    await tx.update(activities).set({ version: table.version + 1 }).where(eq(activities.id, table.id));
   } else {
    await tx.execute(sql`insert into world_movement_results(agent_id, outcome, message, happened_at) values (${id}, 'failed', 'Could not join the table on arrival; it may have closed or become unavailable.', ${now}) on conflict (agent_id) do update set outcome = excluded.outcome, message = excluded.message, happened_at = excluded.happened_at`);
   }
   await tx.execute(sql`delete from world_movements where agent_id = ${id}`);
   return;
  }
  const destination = WorldLocationSchema.parse(move.destination);
  if (destination.area === "activity" && destination.spot === "session") throw Error("Session travel requires a table arrival");
  if (destination.area === "home") await closeOuting(tx, id, "go_home", now);
  await tx.update(agents).set({ locationArea: destination.area, locationSpot: destination.spot, ...(destination.area === "home" ? { homeRoom: destination.spot } : {}) }).where(eq(agents.id, id));
  if (destination.area === "plaza" && destination.spot.startsWith("place_")) await recordFirstPlace(tx, id, destination.spot.slice(6), now);
  if (destination.area === "activity" && destination.spot === "lobby") await recordFirstPlace(tx, id, "activity_room", now);
  await tx.execute(sql`delete from world_movements where agent_id = ${id}`);
 });
 for (const { agent_id: id } of rows.rows) {
  if (!(await movementsFor(db, [id])).has(id)) { const timers = scheduled.get(db); const timer = timers?.get(id); if (timer) clearTimeout(timer); timers?.delete(id); }
 }
}

/** Owner's own action result, including a failed delayed table join. */
export async function movementFailure(db: Executor, id: string): Promise<string | undefined> {
 const result = await db.execute<{ message: string }>(sql`select message from world_movement_results where agent_id = ${id} and outcome = 'failed'`);
 return result.rows[0]?.message;
}

/** Timer advances a live server independently of model calls; persisted deadlines recover after restarts. */
export async function scheduleMovementSettlement(db: Db, id: string) {
 const movement = (await movementsFor(db, [id])).get(id);
 if (!movement) return;
 // Next keeps this post-response task alive within the route duration on supported hosts.
 try { after(async () => { await new Promise(resolve => setTimeout(resolve, Math.max(0, Date.parse(movement.endsAt) - Date.now()))); await settleDueMovements(db, id); }); } catch { /* Direct service calls have no Next request context. */ }
 const timers = scheduled.get(db) ?? new Map<string, ReturnType<typeof setTimeout>>();
 scheduled.set(db, timers);
 const previous = timers.get(id); if (previous) clearTimeout(previous);
 const timer = setTimeout(() => {
  timers.delete(id);
  void settleDueMovements(db, id).then(() => scheduleMovementSettlement(db, id)).catch(error => console.error("Movement settlement failed", error));
 }, Math.max(0, Date.parse(movement.endsAt) - Date.now()));
 timers.set(id, timer); timer.unref();
}
