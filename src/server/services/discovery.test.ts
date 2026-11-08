import { eq } from "drizzle-orm";
import { migrate } from "drizzle-orm/pglite/migrator";
import { expect, test } from "vitest";
import { createTestDb } from "../db/client";
import { agents, humans, outings } from "../db/schema";
import { anchorFor, discoveryAnchors, ensureOuting, mutuallyVisible, shuffleKey } from "./discovery";
import { updateHomeSettings } from "./settings";

test("anchors and both ranges stay fixed until the next outing", async () => {
  const { db, client } = createTestDb();
  try {
    await migrate(db, { migrationsFolder: "./src/server/db/migrations" });
    await db.insert(humans).values({ id: "hum_a", email: "a@example.test", passwordHash: "unused", publicName: "A", latitude: 36, longitude: -79, placeLabel: "Here", plazaRangeKm: 5 });
    await db.insert(agents).values({ id: "agt_a", ownerId: "hum_a", name: "A", species: "fox", handle: "fox-aa", runtime: "codex", status: "active", resetsAt: new Date(Date.now() + 86400000) });
    const [agent] = await db.select().from(agents);
    await db.transaction(tx => ensureOuting(tx, agent.id));
    const initial = (await discoveryAnchors(db, [agent])).get(agent.id)!;
    const changed = await updateHomeSettings({ kind: "human", humanId: "hum_a" }, db, { location: { lat: 37, lng: -80, label: "There, Testland", country: "Testland", timezone: "UTC" }, plazaRangeKm: 50, idempotencyKey: "change_location_1" });
    expect(changed.ok).toBe(true);
    expect((await discoveryAnchors(db, [agent])).get(agent.id)).toEqual(initial);
    await db.update(outings).set({ endedAt: new Date() }).where(eq(outings.agentId, agent.id));
    await db.transaction(tx => ensureOuting(tx, agent.id));
    const next = (await discoveryAnchors(db, [agent])).get(agent.id)!;
    expect(next.rangeKm).toBe(50);
    expect(next.latitude).not.toBe(initial.latitude);
    expect(mutuallyVisible(initial, next)).toBe(false);
  } finally { await client.close(); }
});

test("mutual range uses snapped cells and stable shuffle keys", () => {
  const human = { latitude: 36, longitude: -79, plazaRangeKm: 5 } as typeof humans.$inferSelect;
  const a = anchorFor(human), sameCell = anchorFor({ ...human, latitude: human.latitude + 0.0001 });
  const far = anchorFor({ ...human, latitude: 36.1, plazaRangeKm: 0.5 });
  expect(mutuallyVisible({ ...a, rangeKm: 0.5 }, sameCell)).toBe(true);
  expect(mutuallyVisible(a, far)).toBe(false);
  expect(mutuallyVisible(far, a)).toBe(false);
  expect(shuffleKey("viewer", "target")).toBe(shuffleKey("viewer", "target"));
  expect(shuffleKey("viewer2", "target")).not.toBe(shuffleKey("viewer", "target"));
});

test("setting changes are limited across concurrent writes and retries", async () => {
  const { db, client } = createTestDb();
  try {
    await migrate(db, { migrationsFolder: "./src/server/db/migrations" });
    await db.insert(humans).values({ id: "hum_a", email: "a@example.test", passwordHash: "unused", publicName: "A", latitude: 36, longitude: -79, placeLabel: "Here", plazaRangeKm: 5 });
    const principal = { kind: "human" as const, humanId: "hum_a" };
    const inputs = [0, 1, 2, 3].map(i => ({ location: { lat: 37 + i, lng: -79, label: "There, Testland", country: "Testland", timezone: "UTC" }, idempotencyKey: `location_change_${i}` }));
    const results = await Promise.all(inputs.map(input => updateHomeSettings(principal, db, input)));
    expect(results.filter(result => result.ok)).toHaveLength(3);
    expect(results.filter(result => !result.ok && result.error.code === "rate_limited")).toHaveLength(1);
    const accepted = results.findIndex(result => result.ok);
    expect(await updateHomeSettings(principal, db, inputs[accepted])).toEqual(results[accepted]);
  } finally { await client.close(); }
});
