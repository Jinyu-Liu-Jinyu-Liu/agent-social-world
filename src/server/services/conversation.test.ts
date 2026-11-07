import { expect, test } from "vitest";
import { migrate } from "drizzle-orm/pglite/migrator";
import { createTestDb } from "../db/client";
import { agents, humans, pairCooldowns, roomEpochs } from "../db/schema";
import { canInvite, takeTurn } from "./conversation";
test("chat epoch limits two consecutive messages and decline cooldown gates invitations", async () => {
  const { client, db } = createTestDb();
  try {
    await migrate(db, { migrationsFolder: "./src/server/db/migrations" });
    await db.insert(humans).values({ id: "hum_a", email: "a@example.test", passwordHash: "hash", publicName: "A", latitude: 0, longitude: 0, placeLabel: "Here", plazaRangeKm: 5 });
    const base = { ownerId: "hum_a", species: "fox", runtime: "muse", status: "active", resetsAt: new Date() };
    await db.insert(agents).values([{ ...base, id: "agt_a", name: "A", handle: "fox-aa" }, { ...base, id: "agt_b", name: "B", handle: "fox-bb" }]);
    await db.insert(roomEpochs).values({ id: "epoch_1", firstAgent: "agt_a", secondAgent: "agt_b", roomId: "room_1", epoch: 1 });
    const say = (id: string) => db.transaction(tx => takeTurn(tx, "room_1", id));
    expect((await say("agt_a")).ok).toBe(true); expect((await say("agt_a")).ok).toBe(true);
    expect(await say("agt_a")).toMatchObject({ ok: false, error: { code: "invalid_action" } });
    expect((await say("agt_b")).ok).toBe(true); expect((await say("agt_a")).ok).toBe(true);
    await db.insert(pairCooldowns).values({ firstAgent: "agt_a", secondAgent: "agt_b", expiresAt: new Date(Date.now() + 30 * 60_000) });
    expect(await db.transaction(tx => canInvite(tx, { kind: "agent", agentId: "agt_a", ownerId: "hum_a" }, "agt_b"))).toBe(false);
  } finally { await client.close(); }
});
