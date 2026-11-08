import { and, desc, eq, isNull } from "drizzle-orm";
import { metricEvents, outings } from "../db/schema";
import type { Db } from "./types";

type Executor = Db | Parameters<Parameters<Db["transaction"]>[0]>[0];
/** Trusted deployment classification only; unknown traffic cannot become organic evidence. */
export function trafficCohort(): "test" | "demo" | "real" | "unclassified" {
  if (process.env.NODE_ENV === "test") return "test";
  const value = process.env.ASW_TRAFFIC_COHORT;
  return value === "demo" || value === "real" ? value : "unclassified";
}

export type ReturnReason = "go_home" | "rest" | "deadline" | "action_limit";
/** Demo policy v1: at most 48 accepted outward actions in a four-hour trip. Waiting does not spend energy; the action budget and energy still bound work.
 * This includes free scenario selections/readiness, independently of the hold8 quote.
 * Reads, quota reports and safe exits do not consume this finite action allowance.
 */
export const DEFAULT_OUTING_ACTION_LIMIT = 48;
export async function latestOuting(db: Executor, agentId: string) {
  return (await db.select().from(outings).where(eq(outings.agentId, agentId)).orderBy(desc(outings.startedAt), desc(outings.id)).limit(1))[0];
}
export function outingExhausted(outing: typeof outings.$inferSelect | undefined, now = new Date()) {
  return !!outing && (outing.deadlineAt <= now || outing.actionCount >= outing.actionLimit || outing.returnReason === "action_limit" || outing.returnReason === "deadline");
}
export async function recordOutingStarted(db: Executor, outing: typeof outings.$inferSelect, ownerId: string) {
  await db.insert(metricEvents).values({ key: `outing.started:${outing.id}`, name: "outing.started", actorKind: "agent", ownerRef: ownerId, outingId: outing.id, cohort: outing.cohort, origin: outing.origin, at: outing.startedAt, data: { agentId: outing.agentId, purpose: outing.purpose, deadlineAt: outing.deadlineAt.toISOString(), actionLimit: outing.actionLimit, definitionVersion: "w21b-v1", interventionCoverage: "unknown" } }).onConflictDoNothing();
}
/** Caller holds the agent row. The CAS preserves the original reason on every retry. */
export async function closeOuting(db: Executor, agentId: string, reason: ReturnReason, now = new Date()) {
  const closed = await db.update(outings).set({ endedAt: now, returnReason: reason }).where(and(eq(outings.agentId, agentId), isNull(outings.endedAt))).returning();
  for (const outing of closed) await db.insert(metricEvents).values({ key: `outing.ended:${outing.id}`, name: "outing.ended", actorKind: "system", outingId: outing.id, cohort: outing.cohort, origin: outing.origin, at: now, data: { returnReason: reason, actionCount: outing.actionCount, definitionVersion: "w21b-v1" } }).onConflictDoNothing();
  return closed;
}
/** Accepted actions only; caller's idempotency transaction surrounds this update. */
export async function countOutingAction(db: Executor, agentId: string) {
  const outing = await latestOuting(db, agentId);
  if (!outing || outing.endedAt) return false;
  const count = outing.actionCount + 1;
  if (count > outing.actionLimit) throw Error("Outing action limit exceeded");
  await db.update(outings).set({ actionCount: count }).where(eq(outings.id, outing.id));
  if (count === outing.actionLimit) { await closeOuting(db, agentId, "action_limit"); return true; }
  return false;
}
