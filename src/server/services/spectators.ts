import { and, eq, gt, inArray, lt, sql } from "drizzle-orm";
import { humanSessions, spectatorLeases } from "../db/schema";
import type { Db } from "./types";

// The stream renews every five seconds. A lost connection disappears within 15 seconds.
export const SPECTATOR_LEASE_MS = 15_000;
export async function startSpectating(db: Db, id: string, activityId: string, humanId: string, sessionHash: string) {
  await db.delete(spectatorLeases).where(lt(spectatorLeases.expiresAt, new Date()));
  await db.insert(spectatorLeases).values({ id, activityId, humanId, sessionHash, expiresAt: new Date(Date.now() + SPECTATOR_LEASE_MS) }).onConflictDoNothing();
}
export async function renewSpectating(db: Db, id: string) {
  await db.update(spectatorLeases).set({ expiresAt: new Date(Date.now() + SPECTATOR_LEASE_MS) }).where(eq(spectatorLeases.id, id));
}
export async function stopSpectating(db: Db, id: string) {
  await db.delete(spectatorLeases).where(eq(spectatorLeases.id, id));
}
/** Count people, not tabs; revoked sessions and expired leases do not count. */
export async function spectatorCounts(db: Db, activityIds: readonly string[]): Promise<Map<string, number>> {
  if (!activityIds.length) return new Map();
  const now = new Date();
  const rows = await db.select({ activityId: spectatorLeases.activityId, count: sql<number>`count(distinct ${spectatorLeases.humanId})::int` })
    .from(spectatorLeases).innerJoin(humanSessions, and(eq(humanSessions.tokenHash, spectatorLeases.sessionHash), eq(humanSessions.humanId, spectatorLeases.humanId)))
    .where(and(inArray(spectatorLeases.activityId, [...activityIds]), gt(spectatorLeases.expiresAt, now), gt(humanSessions.expiresAt, now)))
    .groupBy(spectatorLeases.activityId);
  return new Map(rows.map(row => [row.activityId, Number(row.count)]));
}
