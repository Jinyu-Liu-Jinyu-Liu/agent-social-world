import { expect, test } from "vitest";
import { eq } from "drizzle-orm";
import { migrate } from "drizzle-orm/pglite/migrator";
import { createTestDb } from "../db/client";
import { agents, humans, invitations, activityPlayers } from "../db/schema";
import { consumeEnergy, lockEnergyOwners, ownerEnergyView } from "./energy";
import { updateHomeSettings } from "./settings";
import { readyCheck, start, terminateActivity } from "./activities";

test("siblings serialize spending against one owner remainder and retries never mint energy", async () => {
  const { db, client } = createTestDb();
  try {
    await migrate(db, { migrationsFolder: "./src/server/db/migrations" });
    await db.insert(humans).values({ id: "hum_a", email: "a@test.example", passwordHash: "unused", publicName: "A", latitude: 0, longitude: 0, placeLabel: "Here", plazaRangeKm: 5, energyMax: 2 });
    await db.insert(agents).values(["a", "b"].map(x => ({ id: `agt_${x}`, ownerId: "hum_a", name: "Fox", species: "fox", handle: `fox-${x}${x}`, runtime: "muse", status: "active", resetsAt: new Date(Date.now() + 60_000) })));
    const spend = (x: string, key: string) => consumeEnergy({ kind: "agent", agentId: `agt_${x}`, ownerId: "hum_a" }, db, { actionType: "say", funding: "current", idempotencyKey: key });
    const results = await Promise.all([spend("a", "owner_spend_a"), spend("b", "owner_spend_b")]);
    expect(results.filter(r => r.ok)).toHaveLength(1);
    expect(results.find(r => !r.ok)).toMatchObject({ error: { code: "energy_exhausted", retryable: true } });
    expect(await Promise.all([spend("a", "owner_spend_a"), spend("b", "owner_spend_b")])).toEqual(results);
    expect(await db.transaction(tx => ownerEnergyView(tx, "hum_a"))).toEqual({ limit: 2, spent: 2, held: 0, available: 0 });
    const winner = results[0].ok ? "agt_a" : "agt_b";
    // Lowering and then raising a per-agent maximum cannot erase owner spending.
    expect(await updateHomeSettings({ kind: "human", humanId: "hum_a" }, db, { agentEnergy: { agentId: winner, settings: { max: 1, autoRestAtPercent: null } }, idempotencyKey: "shrink_spent" })).toMatchObject({ ok: false, error: { code: "conflict" } });
    expect(await db.transaction(tx => ownerEnergyView(tx, "hum_a"))).toMatchObject({ spent: 2, available: 0 });
    // All sibling windows reset under the owner lock; duplicate workers grant once.
    await db.update(agents).set({ resetsAt: new Date(0) });
    await Promise.all(Array.from({ length: 10 }, () => db.transaction(tx => lockEnergyOwners(tx, ["agt_a", "agt_b"]))));
    expect(await db.transaction(tx => ownerEnergyView(tx, "hum_a"))).toEqual({ limit: 2, spent: 0, held: 0, available: 2 });
  } finally { await client.close(); }
});

test("same-owner paired holds require the aggregate budget and release only unused work once", async () => {
  const { db, client } = createTestDb();
  try {
    await migrate(db, { migrationsFolder: "./src/server/db/migrations" });
    await db.insert(humans).values({ id: "hum_a", email: "a@test.example", passwordHash: "unused", publicName: "A", latitude: 0, longitude: 0, placeLabel: "Here", plazaRangeKm: 5, energyMax: 15 });
    await db.insert(agents).values(["a", "b"].map(x => ({ id: `agt_${x}`, ownerId: "hum_a", name: "Fox", species: "fox", handle: `fox-${x}${x}`, runtime: "muse", status: "active", resetsAt: new Date(Date.now() + 60_000) })));
    const a = { kind: "agent" as const, agentId: "agt_a", ownerId: "hum_a" }, b = { ...a, agentId: "agt_b" };
    const admit = async (suffix: string) => {
      const invitationId = `inv_${suffix}`;
      await db.insert(invitations).values({ id: invitationId, fromAgent: a.agentId, toAgent: b.agentId, kind: "activity", activityType: "midnight-post", status: "accepted", expiresAt: new Date(Date.now() + 60_000) });
      const result = await start(b, db, { type: "midnight-post", invitationId, idempotencyKey: `start_${suffix}` });
      if (!result.ok) throw Error(result.error.code);
      const activityId = result.value.id;
      for (const actor of [a, b]) await readyCheck(actor, db, { activityId, answer: { ready: "try_anyway" }, idempotencyKey: `ready_${suffix}_${actor.agentId}` });
      return activityId;
    };
    const rejected = await admit("insufficient");
    expect((await db.select().from(activityPlayers)).every(p => p.reserved === 0)).toBe(true);
    expect(await db.transaction(tx => ownerEnergyView(tx, a.ownerId))).toEqual({ limit: 15, spent: 0, held: 0, available: 15 });
    await db.update(humans).set({ energyMax: 16 }).where(eq(humans.id, a.ownerId));
    const admitted = await admit("sufficient");
    expect(admitted).not.toBe(rejected);
    expect(await db.transaction(tx => ownerEnergyView(tx, a.ownerId))).toEqual({ limit: 16, spent: 0, held: 16, available: 0 });
    await Promise.all(Array.from({ length: 10 }, () => terminateActivity(db, admitted, "cancelled_by_participant")));
    expect(await db.transaction(tx => ownerEnergyView(tx, a.ownerId))).toEqual({ limit: 16, spent: 0, held: 0, available: 16 });
  } finally { await client.close(); }
});
