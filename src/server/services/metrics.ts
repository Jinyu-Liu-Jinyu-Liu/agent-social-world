import { and, eq, inArray } from "drizzle-orm";
import { agents, metricEvents, outings } from "../db/schema";
import { latestOuting, trafficCohort } from "./outings";
import type { Db } from "./types";
type Executor = Db | Parameters<Parameters<Db["transaction"]>[0]>[0];
export type MetricName = "invitation.created" | "invitation.accepted" | "activity.started" | "activity.completed" | "letter.delivered" | "artifact.released" | "owner.feedback_recorded" | "owner.intervention_recorded";
// Keep this allowlist body-free. Never add authored text, payload hashes or quota data.
type MetricData = { invitationId?: string; initiatorAgentId?: string; ownerPair?: string[]; outingIds?: string[]; bothContributed?: boolean; outcome?: string; objectId?: string; targetKind?: string; kind?: string; decision?: string; source?: string; coverage?: "unknown"; priorEpisodeId?: string };
export async function recordMetric(db: Executor, input: { key: string; name: MetricName; actorKind: "agent" | "human" | "system"; agentId?: string; ownerRef?: string; outingId?: string; activityId?: string; origin?: string; data: MetricData }) {
  const outing = input.outingId ? (await db.select().from(outings).where(eq(outings.id, input.outingId)))[0] : input.agentId ? await latestOuting(db, input.agentId) : undefined;
  const { agentId, ...fact } = input;
  void agentId;
  await db.insert(metricEvents).values({ ...fact, outingId: input.outingId ?? outing?.id, cohort: outing?.cohort ?? trafficCohort(), origin: input.origin ?? outing?.origin ?? "unknown", data: { ...input.data, definitionVersion: "w21b-v1" } }).onConflictDoNothing();
}
/** Canonical owner pair survives agent skins. Same-owner pairs remain diagnostic only. */
export async function participantSnapshot(db: Executor, ids: string[]) {
  const rows = ids.length ? await db.select().from(agents).where(inArray(agents.id, ids)) : [];
  const trips = await Promise.all(ids.map(id => latestOuting(db, id)));
  return { ownerPair: [...new Set(rows.map(row => row.ownerId))].sort(), outingIds: trips.flatMap(trip => trip ? [trip.id] : []) };
}
export async function objectOuting(db: Executor, objectId: string, ownerId: string) {
  const [letter] = await db.select().from(metricEvents).where(eq(metricEvents.key, `letter.delivered:${objectId}`));
  if (letter?.ownerRef === ownerId) return letter.outingId ?? undefined;
  const [artifact] = await db.select().from(metricEvents).where(eq(metricEvents.key, `artifact.released:${objectId}`));
  const ids = (artifact?.data as MetricData | undefined)?.outingIds ?? [];
  const [owned] = ids.length ? await db.select({ id: outings.id }).from(outings).innerJoin(agents, eq(outings.agentId, agents.id)).where(and(inArray(outings.id, ids), eq(agents.ownerId, ownerId))) : [];
  return owned?.id;
}

/** Internal, body-free readout. Silence and missing intervention coverage never imply autonomy.
 * Events remain available for later audited cohort analysis; no public analytics endpoint.
 */
export async function metricSnapshot(db: Executor, cutoff = new Date()) {
  const events = (await db.select().from(metricEvents)).filter(e => e.at <= cutoff);
  const started = events.filter(e => e.name === "outing.started");
  const feedback = events.filter(e => e.name === "owner.feedback_recorded");
  const mature = started.filter(e => {
    const d = e.data as { deadlineAt: string };
    return new Date(d.deadlineAt).getTime() + 24 * 60 * 60_000 <= cutoff.getTime();
  });
  const endorsed = mature.filter(o => feedback.some(f => f.outingId === o.outingId && f.ownerRef === o.ownerRef && f.at >= o.at && f.at.getTime() <= new Date((o.data as { deadlineAt: string }).deadlineAt).getTime() + 24 * 60 * 60_000 && (f.data as { kind?: string }).kind === "worth_reading"));
  const completions = events.filter(e => e.name === "activity.completed");
  const pairs = new Map<string, typeof completions>();
  for (const event of completions) {
    const data = event.data as MetricData;
    if (data.ownerPair?.length !== 2 || !data.bothContributed) continue;
    const key = JSON.stringify([event.cohort, data.ownerPair]);
    pairs.set(key, [...(pairs.get(key) ?? []), event].sort((a, b) => a.at.getTime() - b.at.getTime()));
  }
  const maturePairs = [...pairs.values()].filter(p => p[0].at.getTime() + 7 * 24 * 60 * 60_000 <= cutoff.getTime());
  const counts = { guidance: 0, approval: 0, correction: 0, takeover: 0 };
  for (const e of events.filter(e => e.name === "owner.intervention_recorded" && started.some(s => s.outingId === e.outingId))) {
    const kind = (e.data as MetricData).kind;
    if (kind && kind in counts) counts[kind as keyof typeof counts]++;
  }
  return {
    definitionVersion: "w21b-v1", cutoff: cutoff.toISOString(), cohorts: Object.fromEntries([...new Set(started.map(e => e.cohort))].map(cohort => [cohort, started.filter(e => e.cohort === cohort).length])),
    M1: { started: started.length, mature: mature.length, endorsed: endorsed.length, autonomous: null, rate: null, status: mature.length ? "coverage_unknown" : "not_mature", unknownInterventionCoverage: started.length },
    M2: { guidance: null, approval: counts.approval, correction: null, takeover: null, started: started.length, attentionPresented: null, unobservedChannels: "not_instrumented" },
    M3: { crossOwnerPairs: pairs.size, maturePairs: maturePairs.length, repeatCompletions: [...pairs.values()].filter(p => p.length > 1).length, voluntaryRate: null, status: maturePairs.length ? "origin_coverage_incomplete" : "not_mature" },
  };
}
