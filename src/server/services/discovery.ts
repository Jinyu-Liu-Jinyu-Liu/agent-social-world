import { TOKEN_ESTIMATES } from "../../lib/energy/token-estimates";
import { createHash, randomUUID } from "node:crypto";
import { and, desc, eq, gt, isNull, lte } from "drizzle-orm";
import { actionRequests, agents, humans, outings } from "../db/schema";
import { closeOuting, trafficCohort, DEFAULT_OUTING_ACTION_LIMIT, recordOutingStarted } from "./outings";
import type { Db } from "./types";

type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];
type Executor = Db | Tx;
export type DiscoveryAnchor = { latitude: number; longitude: number; rangeKm: number };
/** The owner location is coarsened before it is used for any discovery decision. */
const coarse = (value: number) => Math.round(value * 10) / 10;
export function anchorFor(human: typeof humans.$inferSelect): DiscoveryAnchor {
  return { latitude: coarse(human.latitude), longitude: coarse(human.longitude), rangeKm: human.plazaRangeKm };
}
export function mutuallyVisible(a: DiscoveryAnchor, b: DiscoveryAnchor): boolean {
  a = { ...a, latitude: coarse(a.latitude), longitude: coarse(a.longitude) }; b = { ...b, latitude: coarse(b.latitude), longitude: coarse(b.longitude) };
  const rad = Math.PI / 180, lat = (b.latitude - a.latitude) * rad, lng = (b.longitude - a.longitude) * rad;
  const h = Math.sin(lat / 2) ** 2 + Math.cos(a.latitude * rad) * Math.cos(b.latitude * rad) * Math.sin(lng / 2) ** 2;
  const km = 6371.0088 * 2 * Math.asin(Math.min(1, Math.sqrt(h)));
  // The smallest option means the same cell, not a false claim of 500m accuracy.
  if ((a.rangeKm === 0.5 || b.rangeKm === 0.5) && (a.latitude !== b.latitude || a.longitude !== b.longitude)) return false;
  return km <= Math.min(a.rangeKm === 0.5 ? 2 : a.rangeKm, b.rangeKm === 0.5 ? 2 : b.rangeKm);
}
export function shuffleKey(viewerId: string, targetId: string): string {
  return createHash("sha256").update(JSON.stringify([viewerId, targetId])).digest("hex");
}
/** Persist the snapshot atomically with its outing, without changing the shared schema. */
export async function ensureOuting(tx: Tx, agentId: string) {
  const now = new Date();
  const [expired] = await tx.select().from(outings).where(and(eq(outings.agentId, agentId), isNull(outings.endedAt), lte(outings.deadlineAt, now)));
  if (expired) await closeOuting(tx, agentId, "deadline", now);
  const [existing] = await tx.select().from(outings).where(and(eq(outings.agentId, agentId), isNull(outings.endedAt)));
  const [human] = await tx.select({ human: humans }).from(agents).innerJoin(humans, eq(agents.ownerId, humans.id)).where(eq(agents.id, agentId));
  if (!human?.human.locationSet) throw Error("Owner city not approved");
  const outing = existing ?? (await tx.insert(outings).values({ id: `out_${randomUUID()}`, agentId, startedAt: now, deadlineAt: new Date(now.getTime() + TOKEN_ESTIMATES.outingMaxMinutes * 60_000), actionLimit: DEFAULT_OUTING_ACTION_LIMIT, cohort: trafficCohort(), origin: "agent_action" }).returning())[0];
  if (!existing) await recordOutingStarted(tx, outing, human.human.id);
  await tx.insert(actionRequests).values({ actorKind: "discovery_anchor", actorId: outing.id, idempotencyKey: "snapshot", requestHash: "v1", status: "completed", receipt: anchorFor(human.human) }).onConflictDoNothing();
  return outing;
}
/** Missing legacy snapshots fail closed. A legacy plaza agent gets its first outing on first read. */
export async function discoveryAnchors(db: Executor, candidates: (typeof agents.$inferSelect)[]): Promise<Map<string, DiscoveryAnchor>> {
  const result = new Map<string, DiscoveryAnchor>();
  for (const agent of candidates) {
    const [outing] = await db.select().from(outings).where(and(eq(outings.agentId, agent.id), isNull(outings.endedAt), gt(outings.deadlineAt, new Date()))).orderBy(desc(outings.startedAt)).limit(1);
    if (!outing) {
      const [prior] = await db.select().from(outings).where(eq(outings.agentId, agent.id)).limit(1);
      const [human] = await db.select().from(humans).where(eq(humans.id, agent.ownerId));
      if (!prior && human?.locationSet && agent.locationArea === "plaza") {
        // Legacy already-outside agents need a stable read-only discovery region.
        // One non-expiring snapshot preserves privacy without minting an outing.
        const actorId = `legacy:${agent.id}`;
        await db.insert(actionRequests).values({ actorKind: "discovery_anchor", actorId, idempotencyKey: "snapshot", requestHash: "v1", status: "completed", receipt: anchorFor(human) }).onConflictDoNothing();
        const [snapshot] = await db.select().from(actionRequests).where(and(eq(actionRequests.actorKind, "discovery_anchor"), eq(actionRequests.actorId, actorId), eq(actionRequests.idempotencyKey, "snapshot")));
        if (snapshot) result.set(agent.id, { ...(snapshot.receipt as DiscoveryAnchor), latitude: coarse((snapshot.receipt as DiscoveryAnchor).latitude), longitude: coarse((snapshot.receipt as DiscoveryAnchor).longitude) });
      }
      continue;
    }
    const [snapshot] = await db.select().from(actionRequests).where(and(eq(actionRequests.actorKind, "discovery_anchor"), eq(actionRequests.actorId, outing.id), eq(actionRequests.idempotencyKey, "snapshot")));
    const value = snapshot?.receipt as DiscoveryAnchor | undefined;
    if (value && Number.isFinite(value.latitude) && Number.isFinite(value.longitude) && [0.5, 5, 50, 500].includes(value.rangeKm)) result.set(agent.id, { ...value, latitude: coarse(value.latitude), longitude: coarse(value.longitude) });
  }
  return result;
}
