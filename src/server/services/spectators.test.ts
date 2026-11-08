import { expect, test } from "vitest";
import { eq } from "drizzle-orm";
import { migrate } from "drizzle-orm/pglite/migrator";
import { createTestDb } from "../db/client";
import { activities, humanSessions, humans, spectatorLeases } from "../db/schema";
import { spectatorCounts, startSpectating, stopSpectating } from "./spectators";

test("counts unique live authenticated humans, expires and revokes leases", async () => {
  const { db, client } = createTestDb();
  try {
    await migrate(db, { migrationsFolder: "./src/server/db/migrations" });
    await db.insert(humans).values(["a", "b"].map(id => ({ id: `hum_${id}`, email: `${id}@example.test`, passwordHash: "unused", publicName: id, latitude: 0, longitude: 0, placeLabel: "Here", plazaRangeKm: 5 })));
    await db.insert(humanSessions).values(["a", "b"].map(id => ({ tokenHash: `hash_${id}`, humanId: `hum_${id}`, expiresAt: new Date(Date.now() + 60_000) })));
    await db.insert(activities).values({ id: "act_test", type: "moonlight-village", phase: "waiting_partner", state: {}, deadlineAt: new Date(Date.now() + 60_000) });
    await startSpectating(db, "lease_a1", "act_test", "hum_a", "hash_a");
    await startSpectating(db, "lease_a2", "act_test", "hum_a", "hash_a");
    await startSpectating(db, "lease_b", "act_test", "hum_b", "hash_b");
    expect((await spectatorCounts(db, ["act_test"])).get("act_test")).toBe(2);
    await stopSpectating(db, "lease_a1");
    expect((await spectatorCounts(db, ["act_test"])).get("act_test")).toBe(2);
    await db.delete(humanSessions).where(eq(humanSessions.tokenHash, "hash_b"));
    expect((await spectatorCounts(db, ["act_test"])).get("act_test")).toBe(1);
    await db.update(spectatorLeases).set({ expiresAt: new Date(0) }).where(eq(spectatorLeases.id, "lease_a2"));
    expect((await spectatorCounts(db, ["act_test"])).get("act_test") ?? 0).toBe(0);
  } finally { await client.close(); }
});
