import { expect, test } from "vitest";
import { migrate } from "drizzle-orm/pglite/migrator";
import { createTestDb } from "../db/client";
import { humans, agents, collectibles, collectibleHolders } from "../db/schema";
import { getDecorations, moveDecoration } from "./decorations";

test("only a holder's owner can move a decoration; retries are idempotent", async () => {
  const { db, client } = createTestDb();
  try {
    await migrate(db, { migrationsFolder: "./src/server/db/migrations" });
    await db.insert(humans).values([1, 2].map(i => ({ id: `hum_${i}`, email: `${i}@example.test`, passwordHash: "unused", publicName: `Person ${i}`, latitude: 36, longitude: -78.9, placeLabel: "Durham", plazaRangeKm: 5 })));
    await db.insert(agents).values([1, 2].map(i => ({ id: `agt_${i}`, ownerId: `hum_${i}`, name: `Agent ${i}`, species: "fox", handle: `fox-${i}x`, runtime: "muse", status: "active", resetsAt: new Date() })));
    await db.insert(collectibles).values({ id: "col_1", data: {}, svg: "" });
    await db.insert(collectibleHolders).values([{ collectibleId: "col_1", agentId: "agt_1" }, { collectibleId: "col_1", agentId: "agt_2" }]);
    const a = { kind: "human" as const, humanId: "hum_1" }, b = { kind: "human" as const, humanId: "hum_2" };
    const input = { id: "col_1", placement: "kitchen" as const, idempotencyKey: "decoration_1" };
    expect((await moveDecoration(a, db, input)).ok).toBe(true);
    expect((await moveDecoration(a, db, input)).ok).toBe(true);
    expect((await moveDecoration(a, db, { ...input, placement: "bathroom" })).ok).toBe(false);
    expect(await getDecorations(a, db)).toMatchObject({ value: [{ id: "col_1", placement: "kitchen" }] });
    expect(await getDecorations(b, db)).toMatchObject({ value: [{ id: "col_1", placement: "living_room" }] });
    expect((await moveDecoration({ kind: "human", humanId: "hum_3" }, db, input)).ok).toBe(false);
    expect((await moveDecoration({ kind: "agent", agentId: "agt_1", ownerId: "hum_1" }, db, input)).ok).toBe(false);
  } finally { await client.close(); }
});
