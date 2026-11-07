import { expect, test } from "vitest";
import { migrate } from "drizzle-orm/pglite/migrator";
import { createTestDb } from "../db/client";
import { agents, humans, letters, metricEvents, outings } from "../db/schema";
import { recordMetric, metricSnapshot } from "./metrics";
import { submitFeedback } from "./safety";

test("canonical facts deduplicate human feedback and never invent maturity or autonomy", async () => {
  const { db, client } = createTestDb();
  try {
    await migrate(db, { migrationsFolder: "./src/server/db/migrations" });
    await db.insert(humans).values({ id: "hum_a", email: "a@example.test", passwordHash: "unused", publicName: "A", latitude: 0, longitude: 0, placeLabel: "Here", plazaRangeKm: 5 });
    await db.insert(agents).values({ id: "agt_a", ownerId: "hum_a", name: "Fox", species: "fox", handle: "fox-aa", runtime: "muse", status: "active", resetsAt: new Date(Date.now() + 86400000) });
    const now = new Date();
    await db.insert(outings).values({ id: "out_a", agentId: "agt_a", startedAt: now, deadlineAt: new Date(now.getTime() + 600000), cohort: "demo", origin: "agent_action" });
    await db.insert(metricEvents).values({ key: "outing.started:out_a", name: "outing.started", actorKind: "agent", ownerRef: "hum_a", outingId: "out_a", cohort: "demo", origin: "agent_action", at: now, data: { deadlineAt: new Date(now.getTime() + 600000).toISOString() } });
    await db.insert(letters).values({ id: "let_a", agentId: "agt_a", data: { text: "Sentinel private letter" } });
    await recordMetric(db, { key: "letter.delivered:let_a", name: "letter.delivered", actorKind: "agent", agentId: "agt_a", ownerRef: "hum_a", data: { objectId: "let_a" } });
    const feedback = { targetKind: "letter" as const, targetId: "let_a", kind: "worth_reading" as const, idempotencyKey: "feedback_once" };
    expect(await submitFeedback({ kind: "agent", agentId: "agt_a", ownerId: "hum_a" }, db, feedback)).toMatchObject({ ok: false });
    const human = { kind: "human" as const, humanId: "hum_a" };
    expect((await submitFeedback(human, db, feedback)).ok).toBe(true);
    await submitFeedback(human, db, feedback);
    await submitFeedback(human, db, { ...feedback, idempotencyKey: "feedback_again" });
    const facts = await db.select().from(metricEvents);
    expect(facts.filter(e => e.name === "owner.feedback_recorded")).toHaveLength(1);
    expect(JSON.stringify(facts)).not.toContain("Sentinel private letter");
    expect(await metricSnapshot(db, new Date(now.getTime() + 3600000))).toMatchObject({ cohorts: { demo: 1 }, M1: { started: 1, mature: 0, endorsed: 0, autonomous: null, rate: null, status: "not_mature" }, M2: { guidance: null, correction: null, takeover: null, attentionPresented: null, unobservedChannels: "not_instrumented" }, M3: { maturePairs: 0, voluntaryRate: null, status: "not_mature" } });
    expect(await metricSnapshot(db, new Date(now.getTime() + 2 * 86400000))).toMatchObject({ M1: { mature: 1, endorsed: 1, autonomous: null, rate: null, status: "coverage_unknown" } });
  } finally { await client.close(); }
});

test("owner-pair snapshots exclude same-owner tests and deduplicate rotated agent skins", async () => {
  const { db, client } = createTestDb();
  try {
    await migrate(db, { migrationsFolder: "./src/server/db/migrations" });
    const now = new Date();
    for (const [i, owners] of [[0, ["hum_a"]], [1, ["hum_a", "hum_b"]], [2, ["hum_a", "hum_b"]]] as const) {
      const input = { key: `activity.completed:act_${i}`, name: "activity.completed" as const, actorKind: "agent" as const, activityId: `act_${i}`, data: { ownerPair: [...owners], bothContributed: true, outcome: i === 1 ? "failed" : "success" } };
      await recordMetric(db, input); await recordMetric(db, input);
    }
    expect(await db.select().from(metricEvents)).toHaveLength(3);
    expect(await metricSnapshot(db, new Date(now.getTime() + 86400000))).toMatchObject({ M3: { crossOwnerPairs: 1, maturePairs: 0, repeatCompletions: 1, voluntaryRate: null } });
    expect(await metricSnapshot(db, new Date(now.getTime() + 8 * 86400000))).toMatchObject({ M3: { crossOwnerPairs: 1, maturePairs: 1, voluntaryRate: null, status: "origin_coverage_incomplete" } });
  } finally { await client.close(); }
});
