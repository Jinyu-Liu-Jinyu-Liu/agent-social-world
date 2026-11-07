import { expect, test } from "vitest";
import { migrate } from "drizzle-orm/pglite/migrator";
import { createTestDb } from "../db/client";
import { agents, humans } from "../db/schema";
import { consumeEnergy, getEnergy, reportQuota } from "./energy";
test("energy writes replay, reject conflicting keys, and reset without losing reservations", async () => {
  const { db, client } = createTestDb();
  try {
    await migrate(db, { migrationsFolder: "./src/server/db/migrations" });
    await db.insert(humans).values({ id: "hum_a", email: "a@example.test", passwordHash: "hash", publicName: "A", latitude: 0, longitude: 0, placeLabel: "Here", plazaRangeKm: 5 });
    await db.insert(agents).values({ id: "agt_a", ownerId: "hum_a", name: "Fox", species: "fox", handle: "fox-aa", runtime: "muse", status: "active", energyCurrent: 5, energyReserved: 10, resetsAt: new Date(0) });
    const principal = { kind: "agent" as const, agentId: "agt_a", ownerId: "hum_a" };
    expect(await getEnergy(principal, db, { agentId: "agt_a" })).toMatchObject({ ok: true, value: { current: 90, reserved: 10 } });
    const input = { actionType: "go" as const, funding: "current" as const, idempotencyKey: "attempt_123" };
    expect(await consumeEnergy(principal, db, input)).toMatchObject({ ok: true, value: { current: 89 } });
    expect(await consumeEnergy(principal, db, input)).toMatchObject({ ok: true, value: { current: 89 } });
    expect(await consumeEnergy(principal, db, { ...input, actionType: "say" })).toMatchObject({ ok: false, error: { code: "conflict" } });
    expect(await reportQuota(principal, db, { report: { status: "sufficient", /* W1h compile fix */ remainingPercent: 40 }, idempotencyKey: "report_123" })).toMatchObject({ ok: true, value: { source: "self_reported", report: { status: "sufficient", /* W1h compile fix */ remainingPercent: 40 } } });
  } finally { await client.close(); }
});
