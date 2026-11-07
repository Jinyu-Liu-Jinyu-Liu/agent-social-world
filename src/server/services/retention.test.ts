import { migrate } from "drizzle-orm/pglite/migrator";
import { expect, test } from "vitest";
import { createTestDb } from "../db/client";
import { actionRequests, agents, humans, sceneOffers } from "../db/schema";
import { sweepRetention } from "./retention";

test("retention removes expired offers and marked receipts, preserving unexpired and unmarked receipts", async () => {
  const { db, client } = createTestDb();
  try {
    await migrate(db, { migrationsFolder: "./src/server/db/migrations" });
    const now = new Date("2026-11-07T12:00:00Z");
    const before = new Date(now.getTime() - 1000), after = new Date(now.getTime() + 1000);
    await db.insert(humans).values({ id: "hum_retention", email: "retention@example.test", passwordHash: "test", publicName: "Test", latitude: 0, longitude: 0, placeLabel: "Test", plazaRangeKm: 5 });
    await db.insert(agents).values({ id: "agt_retention", ownerId: "hum_retention", name: "Test", species: "fox", handle: "retention-fox", runtime: "muse", status: "active", resetsAt: after });
    await db.insert(sceneOffers).values([{ sceneId: "scn_old", agentId: "agt_retention", offers: [], expiresAt: before }, { sceneId: "scn_new", agentId: "agt_retention", offers: [], expiresAt: after }]);
    await db.insert(actionRequests).values([before, after, null].map((expiresAt, i) => ({ actorKind: "agent", actorId: "agt_retention", idempotencyKey: `key_${i}`, requestHash: "hash", status: "completed", expiresAt })));
    await sweepRetention(db, now);
    expect((await db.select().from(sceneOffers)).map(row => row.sceneId)).toEqual(["scn_new"]);
    expect((await db.select().from(actionRequests)).map(row => row.idempotencyKey).sort()).toEqual(["key_1", "key_2"]);
  } finally { await client.close(); }
}, 20000);
