import { expect, test } from "vitest";
import { migrate } from "drizzle-orm/pglite/migrator";
import { createTestDb } from "../db/client";
import { actionRequests, agents, humans } from "../db/schema";
import { updateHomeSettings } from "./settings";

test("settings enforce ownership and preserve held energy", async () => {
  const { db, client } = createTestDb();
  try {
    await migrate(db, { migrationsFolder: "./src/server/db/migrations" });
    await db.insert(humans).values({ id: "hum_1", email: "one@example.test", passwordHash: "unused", publicName: "Owner", latitude: 36, longitude: -78.9, placeLabel: "Durham", plazaRangeKm: 5 });
    await db.insert(agents).values({ id: "agt_1", ownerId: "hum_1", name: "Fox", species: "fox", handle: "fox-aa", runtime: "muse", status: "active", resetsAt: new Date(Date.now() + 86400000), energyCurrent: 6000, energyReserved: 2000 });
    const owner = { kind: "human" as const, humanId: "hum_1" };
    const agentEnergy = { agentId: "agt_1", settings: { max: 1000, autoRestAtPercent: 20 } };
    expect((await updateHomeSettings(owner, db, { agentEnergy, idempotencyKey: "settings_bad" })).ok).toBe(false);
    expect((await updateHomeSettings({ kind: "human", humanId: "hum_2" }, db, { agentEnergy, idempotencyKey: "settings_other" })).ok).toBe(false);
    const input = { agentEnergy: { agentId: "agt_1", settings: { max: 5000, limit: 5000, autoRestAtPercent: null } }, timezone: "America/Los_Angeles", idempotencyKey: "settings_good" };
    const result = await updateHomeSettings(owner, db, input);
    expect(result.ok).toBe(true);
    expect(await updateHomeSettings(owner, db, input)).toEqual(result);
    const [row] = await db.select().from(agents);
    expect([row.energyMax, row.energyCurrent, row.energyReserved, row.autoRestAtPercent]).toEqual([5000, 1000, 2000, null]);
  } finally { await client.close(); }
});

test("legacy coordinates are coarsened for reads without rewriting stored coordinates", async () => {
  const { db, client } = createTestDb();
  try {
    await migrate(db, { migrationsFolder: "./src/server/db/migrations" });
    await db.insert(humans).values({ id: "hum_old", email: "old@example.test", passwordHash: "unused", publicName: "Owner", latitude: 36.04, longitude: -78.94, placeLabel: "Old, Testland", timezone: "UTC", plazaRangeKm: 5 });
    const result = await updateHomeSettings({ kind: "human", humanId: "hum_old" }, db, { location: { lat: 36, lng: -78.9, label: "Old, Testland", country: "Testland", timezone: "UTC" }, idempotencyKey: "preserve_legacy" });
    expect(result.ok && result.value.location).toMatchObject({ lat: 36, lng: -78.9 });
    if (!result.ok) throw Error("settings failed");
    await db.update(actionRequests).set({ receipt: { ...result, value: { ...result.value, location: { ...result.value.location, lat: 36.04, lng: -78.94 } } } });
    const replay = await updateHomeSettings({ kind: "human", humanId: "hum_old" }, db, { location: { lat: 36, lng: -78.9, label: "Old, Testland", country: "Testland", timezone: "UTC" }, idempotencyKey: "preserve_legacy" });
    expect(replay.ok && replay.value.location).toMatchObject({ lat: 36, lng: -78.9 });
    const [row] = await db.select().from(humans);
    expect(row.latitude).toBeCloseTo(36.04, 2); expect(row.longitude).toBeCloseTo(-78.94, 2);
  } finally { await client.close(); }
});
