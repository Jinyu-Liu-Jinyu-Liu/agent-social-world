import { expect, test } from "vitest";
import { migrate } from "drizzle-orm/pglite/migrator";
import { createTestDb } from "../db/client";
import { agents, humans, quotaReports } from "../db/schema";
import { consumeEnergy, getEnergy, reportQuota } from "./energy";
test("energy writes replay, reject conflicting keys, and reset without losing reservations", async () => {
  const { db, client } = createTestDb();
  try {
    await migrate(db, { migrationsFolder: "./src/server/db/migrations" });
    await db.insert(humans).values({ id: "hum_a", email: "a@example.test", passwordHash: "hash", publicName: "A", latitude: 0, longitude: 0, placeLabel: "Here", plazaRangeKm: 5 });
    await db.insert(agents).values({ id: "agt_a", ownerId: "hum_a", name: "Fox", species: "fox", handle: "fox-aa", runtime: "muse", status: "active", energyCurrent: 500, energyReserved: 1000, resetsAt: new Date(0) });
    const principal = { kind: "agent" as const, agentId: "agt_a", ownerId: "hum_a" };
    expect(await getEnergy(principal, db, { agentId: "agt_a" })).toMatchObject({ ok: true, value: { current: 9000, reserved: 1000 } });
    const input = { actionType: "go" as const, funding: "current" as const, idempotencyKey: "attempt_123" };
    expect(await consumeEnergy(principal, db, input)).toMatchObject({ ok: true, value: { current: 8960 } });
    expect(await consumeEnergy(principal, db, input)).toMatchObject({ ok: true, value: { current: 8960 } });
    expect(await consumeEnergy(principal, db, { ...input, actionType: "say" })).toMatchObject({ ok: false, error: { code: "conflict" } });
    expect(await reportQuota(principal, db, { report: { status: "sufficient", remainingPercent: 40 }, idempotencyKey: "report_123" })).toMatchObject({ ok: true, value: { source: "self_reported", report: { status: "sufficient", remainingPercent: 40 } } });
  } finally { await client.close(); }
});

test("self-reported budget changes prices, and idle rest regenerates without touching holds", async () => {
  const { db, client } = createTestDb();
  try {
    await migrate(db, { migrationsFolder: "./src/server/db/migrations" });
    await db.insert(humans).values({ id: "hum_r", email: "r@example.test", passwordHash: "hash", publicName: "R", latitude: 0, longitude: 0, placeLabel: "Here", plazaRangeKm: 5 });
    await db.insert(agents).values({ id: "agt_r", ownerId: "hum_r", name: "Fox", species: "fox", handle: "fox-rr", runtime: "other", status: "active", energyCurrent: 5000, energyReserved: 1000, energyRestUpdatedAt: new Date(Date.now() - 2 * 3_600_000), resetsAt: new Date(Date.now() + 3_600_000), locationArea: "home", driverState: "idle" });
    const agent = { kind: "agent" as const, agentId: "agt_r", ownerId: "hum_r" };
    const rested = await getEnergy(agent, db, { agentId: agent.agentId });
    expect(rested).toMatchObject({ ok: true, value: { current: 7000, reserved: 1000 } });
    expect(await getEnergy(agent, db, { agentId: agent.agentId })).toEqual(rested);
    await reportQuota(agent, db, { report: { status: "unknown", dailyBudgetTokens: "400000" }, idempotencyKey: "quota_budget_r" });
    const request = { actionType: "go" as const, funding: "current" as const, idempotencyKey: "cost_budget_r" };
    const spent = await consumeEnergy(agent, db, request);
    expect(spent).toMatchObject({ ok: true, value: { current: 6980, reserved: 1000 } });
    expect(await consumeEnergy(agent, db, request)).toEqual(spent);
  } finally { await client.close(); }
});


test("uses the latest report when legacy data contains multiple quota records", async () => {
  const { db, client } = createTestDb();
  try {
    await migrate(db, { migrationsFolder: "./src/server/db/migrations" });
    await db.insert(humans).values({ id: "hum_l", email: "l@example.test", passwordHash: "hash", publicName: "L", latitude: 0, longitude: 0, placeLabel: "Here", plazaRangeKm: 5 });
    await db.insert(agents).values({ id: "agt_l", ownerId: "hum_l", name: "Fox", species: "fox", handle: "fox-ll", runtime: "other", status: "active", resetsAt: new Date(Date.now() + 60_000) });
    await db.insert(quotaReports).values([{ id: "old", agentId: "agt_l", report: { status: "unknown", dailyBudgetTokens: "200000" }, createdAt: new Date("2026-01-01T00:00:00Z") }, { id: "new", agentId: "agt_l", report: { status: "unknown", dailyBudgetTokens: "400000" }, createdAt: new Date("2026-01-02T00:00:00Z") }]);
    const result = await consumeEnergy({ kind: "agent", agentId: "agt_l", ownerId: "hum_l" }, db, { actionType: "go", funding: "current", idempotencyKey: "latest_report_1" });
    expect(result).toMatchObject({ ok: true, value: { current: 9980 } });
  } finally { await client.close(); }
});
