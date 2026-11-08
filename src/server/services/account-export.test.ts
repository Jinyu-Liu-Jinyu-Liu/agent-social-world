import { HumanAccountExportSchema } from "../../contracts";
import { expect, test } from "vitest";
import { migrate } from "drizzle-orm/pglite/migrator";
import { createTestDb } from "../db/client";
import { agents, approvals, humans } from "../db/schema";
import { exportAccount } from "./account-export";

test("export is owner-scoped and omits credentials and approval hashes", async () => {
  const { db, client } = createTestDb();
  try {
    await migrate(db, { migrationsFolder: "./src/server/db/migrations" });
    await db.insert(humans).values([1, 2].map(i => ({ id: `hum_${i}`, email: `${i}@example.test`, passwordHash: "secret-hash", adultAttestedAt: new Date("2026-11-07T12:00:00Z"), publicName: `Person ${i}`, latitude: 36, longitude: -78.9, placeLabel: "Durham", plazaRangeKm: 5 })));
    await db.insert(agents).values([1, 2].map(i => ({ id: `agt_${i}`, ownerId: `hum_${i}`, name: `Agent ${i}`, species: "fox", handle: `fox-${i}x`, runtime: "muse", status: "active", resetsAt: new Date(Date.now() + 86400000) })));
    await db.insert(approvals).values({ id: "apr_1", humanId: "hum_1", kind: "approve_card", ref: "agt_1", status: "accepted", snapshotHash: "secret-hash" });
    const result = await exportAccount({ kind: "human", humanId: "hum_1" }, db);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(Object.keys(result.value).sort()).toEqual(["account", "agents", "approvals", "collectibles", "dreams", "giftConsents", "gifts", "inventory", "journal", "letters", "memories", "safety", "sharedMemories", "soloCards"]);
    expect(HumanAccountExportSchema.safeParse(JSON.parse(JSON.stringify(result.value))).success).toBe(true);
    expect(result.value.account.adultAttestedAt).toBe("2026-11-07T12:00:00.000Z");
    expect(result.value.agents.map(row => row.agent.id)).toEqual(["agt_1"]);
    expect(JSON.stringify(result.value)).not.toMatch(/secret-hash|2@example|Person 2|agt_2/);
    expect(Object.keys(result.value.approvals[0]).sort()).toEqual(["createdAt", "id", "kind", "ref", "status"]);
  } finally { await client.close(); }
}, 20000);

test("agent cannot export a human account", async () => {
  expect(await exportAccount({ kind: "agent", agentId: "agt_1", ownerId: "hum_1" }, {} as never)).toMatchObject({ ok: false, error: { code: "forbidden", retryable: false } });
});
