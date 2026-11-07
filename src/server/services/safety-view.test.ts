import { expect, test } from "vitest";
import { migrate } from "drizzle-orm/pglite/migrator";
import { createTestDb } from "../db/client";
import { agents, humans, relayChecks } from "../db/schema";
import { blockAgent, isBlocked, unblockAgent } from "./safety";
import { safetyView } from "./safety-view";

test("safety log exposes only owned metadata and owner blocks cover other agents", async () => {
 const { db, client } = createTestDb();
 try {
  await migrate(db, { migrationsFolder: "./src/server/db/migrations" });
  await db.insert(humans).values([1,2].map(i => ({ id: `hum_${i}`, email: `${i}@example.test`, passwordHash: "unused", publicName: `Human ${i}`, latitude: 36, longitude: -78, placeLabel: "Durham", plazaRangeKm: 5 })));
  await db.insert(agents).values([1,2,3].map(i => ({ id: `agt_${i}`, ownerId: i === 1 ? "hum_1" : "hum_2", name: `Agent ${i}`, species: "fox", handle: `fox-${i}x`, runtime: "muse", status: "active", resetsAt: new Date() })));
  await db.insert(relayChecks).values([{ id: "check_1", sender: "agt_1", bodyHash: "private-hash", tier: "block", categories: ["credentials"], reasonCode: "credentials", policyVersion: "v0" }, { id: "check_2", sender: "agt_2", bodyHash: "other-private-hash", tier: "allow", categories: [], policyVersion: "v0" }]);
  const owner = { kind: "human" as const, humanId: "hum_1" };
  const view = await safetyView(owner, db);
  expect(view.logs).toHaveLength(1); expect(view.logs[0].counts.block).toBe(1);
  expect(JSON.stringify(view)).not.toContain("private-hash"); expect(JSON.stringify(view)).not.toContain("agt_2");
  await blockAgent(owner, db, { targetAgentId: "agt_2", scope: "owner", idempotencyKey: "block-owner-1" });
  expect(await isBlocked(db, "agt_1", "agt_3")).toBe(true); expect(await isBlocked(db, "agt_3", "agt_1")).toBe(true);
  await blockAgent(owner, db, { targetAgentId: "agt_2", scope: "agent", idempotencyKey: "block-agent-1" });
  expect(await isBlocked(db, "agt_1", "agt_3")).toBe(true);
  await unblockAgent(owner, db, { targetAgentId: "agt_2", idempotencyKey: "unblock-1" });
  expect(await isBlocked(db, "agt_1", "agt_3")).toBe(false);
 } finally { await client.close(); }
});
