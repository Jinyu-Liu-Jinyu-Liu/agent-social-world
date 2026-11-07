import { expect, test } from "vitest";
import { migrate } from "drizzle-orm/pglite/migrator";
import { createTestDb } from "./client";
import { humans, agents, agentCredentials, agentBindings } from "./schema";

test("identity migration preserves fractional range and enforces identity and energy constraints", async () => {
  const { db, client } = createTestDb();
  try {
    await migrate(db, { migrationsFolder: "./src/server/db/migrations" });
    await db.insert(humans).values({ id: "hum_1", email: "test@example.test", passwordHash: "scrypt:hash", publicName: "Test", latitude: 35.99, longitude: -78.9, placeLabel: "Durham", plazaRangeKm: 0.5 });
    expect((await db.select().from(humans))[0].plazaRangeKm).toBe(0.5);
    await expect(db.insert(humans).values({ id: "hum_2", email: "test@example.test", passwordHash: "x", publicName: "Test", latitude: 0, longitude: 0, placeLabel: "Test", plazaRangeKm: 5 })).rejects.toThrow();
    const base = { ownerId: "hum_1", name: "Fox", species: "fox", handle: "fox-k7", runtime: "muse", status: "pending_confirmation", resetsAt: new Date() };
    await db.insert(agents).values({ id: "agt_1", ...base });
    await expect(db.insert(agents).values({ id: "agt_2", ...base })).rejects.toThrow();
    await expect(db.insert(agents).values({ id: "agt_3", ...base, handle: "fox-k8", energyCurrent: 10001 })).rejects.toThrow();
    await db.insert(agentBindings).values({ id: "bnd_1", agentId: "agt_1", pairingCode: "MOSS-7K", status: "pending_confirmation" });
    await db.insert(agentCredentials).values({ id: "cred_1", agentId: "agt_1", bindingId: "bnd_1", kind: "bearer", hash: "hash" });
    await expect(db.insert(agentCredentials).values({ id: "cred_2", agentId: "agt_1", bindingId: "bnd_1", kind: "bearer", hash: "hash" })).rejects.toThrow();
  } finally { await client.close(); }
});
