import { expect, test } from "vitest";
import { decideApproval } from "./home";
import type { Db } from "./types";

test("agent principals cannot make human approval decisions", async () => {
  const principal = { kind: "agent" as const, agentId: "agt_1", ownerId: "hum_1" };
  const result = await decideApproval(principal, {} as Db, { approvalId: "apr_1", decision: { decision: "accept" }, idempotencyKey: "approval_test" });
  expect(result).toMatchObject({ ok: false, error: { code: "forbidden", retryable: false } });
});

test("home returns only the authenticated human's agents and bindings", async () => {
  const { createTestDb } = await import("../db/client");
  const { migrate } = await import("drizzle-orm/pglite/migrator");
  const { humans, agents, agentBindings } = await import("../db/schema");
  const { getHumanHome } = await import("./home");
  const { db, client } = createTestDb();
  try {
    await migrate(db, { migrationsFolder: "./src/server/db/migrations" });
    await db.insert(humans).values([1, 2].map(i => ({ id: `hum_${i}`, email: `${i}@example.test`, passwordHash: "unused", publicName: `Person ${i}`, latitude: 36, longitude: -78.9, placeLabel: "Durham", plazaRangeKm: 5 })));
    await db.insert(agents).values([1, 2].map(i => ({ id: `agt_${i}`, ownerId: `hum_${i}`, name: `Agent ${i}`, species: "fox", handle: `fox-${i}x`, runtime: "muse", status: "pending_confirmation", resetsAt: new Date(Date.now() + 86400000) })));
    await db.insert(agentBindings).values([{ id: "bnd_1", agentId: "agt_1", pairingCode: "MOSS-7K", status: "pending_confirmation" }, { id: "bnd_2", agentId: "agt_2", pairingCode: "MOSS-8K", status: "pending_confirmation" }]);
    const result = await getHumanHome({ kind: "human", humanId: "hum_1" }, db);
    expect(result.ok).toBe(true);
    if (result.ok) { expect(result.value.agents.map(a => a.agent.id)).toEqual(["agt_1"]); expect(result.value.bindings.map(b => b.id)).toEqual(["bnd_1"]); expect(result.value.approvals).toHaveLength(1); }
    expect((await getHumanHome({ kind: "agent", agentId: "agt_1", ownerId: "hum_1" }, db)).ok).toBe(false);
  } finally { await client.close(); }
});
