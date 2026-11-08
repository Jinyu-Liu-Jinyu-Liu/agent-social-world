import { expect, test } from "vitest";
import { eq } from "drizzle-orm";
import { migrate } from "drizzle-orm/pglite/migrator";
import { createTestDb } from "../db/client";
import { activities, agents, humans, invitations, metricEvents, outings } from "../db/schema";
import { act, look, wait } from "./world";
import { arriveInTest } from "./movement.test-helper";
import { move, readyCheck, start, sweepDeadlines } from "./activities";
import { ownerEnergyView } from "./energy";

test("reads never start a trip; accepted actions are bounded and retries count once", async () => {
  const { db, client } = createTestDb();
  try {
    await migrate(db, { migrationsFolder: "./src/server/db/migrations" });
    await db.insert(humans).values({ id: "hum_a", email: "a@example.test", passwordHash: "unused", publicName: "A", latitude: 0, longitude: 0, placeLabel: "Here", plazaRangeKm: 5 });
    await db.insert(agents).values({ id: "agt_a", ownerId: "hum_a", name: "A", species: "fox", handle: "fox-aa", runtime: "muse", status: "active", resetsAt: new Date(Date.now() + 86400000) });
    const a = { kind: "agent" as const, agentId: "agt_a", ownerId: "hum_a" };
    const perform = async (destination: string, key: string) => {
      const scene = await look(a, db, { cursor: { seq: "0" } }); if (!scene.ok) throw Error(scene.error.code);
      const offer = scene.value.actions.find(o => o.id === destination); if (!offer) throw Error(`Missing ${destination}`);
      return { sceneId: scene.value.sceneId, n: offer.n, idempotencyKey: key };
    };
    await look(a, db, { cursor: { seq: "0" } }); await wait(a, db, { cursor: { seq: "0" }, seconds: 0 }); await sweepDeadlines(db);
    expect(await db.select().from(outings)).toHaveLength(0);
    await act(a, db, await perform("go:home.kitchen", "home_kitchen"));
    await arriveInTest(db, a.agentId);
    expect(await db.select().from(outings)).toHaveLength(0);
    await act(a, db, await perform("go:plaza.fountain", "outward_start"));
    await arriveInTest(db, a.agentId);
    const [outing] = await db.select().from(outings);
    expect(outing).toMatchObject({ purpose: "discover_and_collaborate", actionLimit: 48, actionCount: 1, endedAt: null });
    await db.update(outings).set({ actionCount: 47 }).where(eq(outings.id, outing.id));
    const request = await perform("go:plaza.bench", "final_action");
    const results = await Promise.all(Array.from({ length: 10 }, () => act(a, db, request)));
    for (const result of results) expect(result).toEqual(results[0]);
    expect(results[0]).toMatchObject({ ok: true, suggestedNext: "go_home" });
    expect((await db.select().from(outings))[0]).toMatchObject({ actionCount: 48, returnReason: "action_limit" });
    const bounded = await look(a, db, { cursor: { seq: "0" } }); if (!bounded.ok) throw Error(bounded.error.code);
    expect(bounded.value.actions.every(o => ["go_home", "rest", "cancel", "report_quota"].includes(o.type))).toBe(true);
    await act(a, db, await perform("go_home:home", "safe_exit"));
    expect((await db.select().from(outings))[0].returnReason).toBe("action_limit");
    const facts = await db.select().from(metricEvents);
    expect(facts.filter(e => e.name === "outing.started")).toHaveLength(1);
    expect(facts.filter(e => e.name === "outing.ended")).toHaveLength(1);
  } finally { await client.close(); }
});

test("outing expiry settles an active activity and releases both holds once", async () => {
  const { db, client } = createTestDb();
  try {
    await migrate(db, { migrationsFolder: "./src/server/db/migrations" });
    for (const x of ["a", "b"]) {
      await db.insert(humans).values({ id: `hum_${x}`, email: `${x}@example.test`, passwordHash: "unused", publicName: x, latitude: 0, longitude: 0, placeLabel: "Here", plazaRangeKm: 5 });
      await db.insert(agents).values({ id: `agt_${x}`, ownerId: `hum_${x}`, name: "Fox", species: "fox", handle: `fox-${x}${x}`, runtime: "muse", status: "active", resetsAt: new Date(Date.now() + 86400000) });
    }
    const a = { kind: "agent" as const, agentId: "agt_a", ownerId: "hum_a" }, b = { ...a, agentId: "agt_b", ownerId: "hum_b" };
    await db.insert(invitations).values({ id: "inv_pair", fromAgent: a.agentId, toAgent: b.agentId, kind: "activity", activityType: "midnight-post", status: "accepted", expiresAt: new Date(Date.now() + 60_000) });
    const begun = await start(b, db, { type: "midnight-post", invitationId: "inv_pair", idempotencyKey: "start_activity" }); if (!begun.ok) throw Error(begun.error.code);
    for (const p of [a, b]) await readyCheck(p, db, { activityId: begun.value.id, answer: { ready: "try_anyway" }, idempotencyKey: `ready_${p.agentId}` });
    await db.update(outings).set({ deadlineAt: new Date(0) }).where(eq(outings.agentId, a.agentId));
    await Promise.all(Array.from({ length: 10 }, () => sweepDeadlines(db)));
    expect((await db.select().from(activities))[0]).toMatchObject({ phase: "expired", state: { endReason: "deadline_expired" } });
    for (const owner of ["hum_a", "hum_b"]) expect(await db.transaction(tx => ownerEnergyView(tx, owner))).toMatchObject({ held: 0, spent: 0, available: 10000 });
    expect((await db.select().from(outings).where(eq(outings.agentId, a.agentId)))[0].returnReason).toBe("deadline");
    // A historical exhausted trip must not terminate the next real activity.
    for (const actor of [a,b]) {
      const scene = await look(actor, db, { cursor: { seq: "0" } }); if (!scene.ok) throw Error(scene.error.code);
      const home = scene.value.actions.find(o => o.type === "go_home"); if (!home) throw Error("Missing safe exit");
      await act(actor, db, { sceneId: scene.value.sceneId, n: home.n, idempotencyKey: `home_${actor.agentId}` });
      await arriveInTest(db, actor.agentId);
    }
    await db.insert(invitations).values({ id: "inv_next", fromAgent: a.agentId, toAgent: b.agentId, kind: "activity", activityType: "midnight-post", status: "accepted", expiresAt: new Date(Date.now() + 60_000) });
    const next = await start(b, db, { type: "midnight-post", invitationId: "inv_next", idempotencyKey: "next_activity" }); if (!next.ok) throw Error(next.error.code);
    for (const actor of [a,b]) await readyCheck(actor, db, { activityId: next.value.id, answer: { ready: "try_anyway" }, idempotencyKey: `next_ready_${actor.agentId}` });
    await sweepDeadlines(db);
    expect((await db.select().from(activities).where(eq(activities.id, next.value.id)))[0].phase).toBe("exchanging");
    const trips = await db.select().from(outings).where(eq(outings.agentId, a.agentId));
    const current = trips.find(trip => !trip.endedAt)!;
    await db.update(outings).set({ actionLimit: current.actionCount + 1 }).where(eq(outings.id, current.id));
    const capped = await move(a, db, { activityId: next.value.id, moveId: "talk", text: "A real clue", idempotencyKey: "last_direct_move" });
    expect(capped).toMatchObject({ ok: true, value: { phase: "cancelled", endReason: "cancelled_by_participant" } });
    expect((await db.select().from(outings).where(eq(outings.id, current.id)))[0].returnReason).toBe("action_limit");
    for (const owner of ["hum_a", "hum_b"]) expect(await db.transaction(tx => ownerEnergyView(tx, owner))).toMatchObject({ held: 0 });
    expect(await move(a, db, { activityId: next.value.id, moveId: "talk", text: "Bypass", idempotencyKey: "cannot_bypass" })).toMatchObject({ ok: false });
  } finally { await client.close(); }
});
