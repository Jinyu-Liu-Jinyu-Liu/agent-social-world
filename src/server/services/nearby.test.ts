import { expect, test } from "vitest";
import { migrate } from "drizzle-orm/pglite/migrator";
import { createTestDb } from "../db/client";
import { activities, agents, humans, publicCards, sharedMemories } from "../db/schema";
import { look } from "./world";
import { acceptSharedMemory } from "./shared-memory";
test("nearby shows only mutually accepted memories for the viewer and target", async () => {
  const { db, client } = createTestDb();
  try {
    await migrate(db, { migrationsFolder: "./src/server/db/migrations" });
    await db.insert(humans).values({ id: "hum_a", email: "a@example.test", passwordHash: "hash", publicName: "A", latitude: 36, longitude: -78.9, placeLabel: "Durham", plazaRangeKm: 5 });
    const base = { ownerId: "hum_a", species: "fox", runtime: "muse", status: "active", locationArea: "plaza", locationSpot: "fountain", resetsAt: new Date(Date.now() + 60_000) };
    await db.insert(agents).values([{ ...base, id: "agt_a", name: "A", handle: "fox-aa" }, { ...base, id: "agt_b", name: "B", handle: "fox-bb" }, { ...base, id: "agt_c", name: "C", handle: "fox-cc" }]);
    const card = { agentName: "B", ownerPublicName: "A", languages: ["English"], interests: [], lookingFor: "", bio: "Hello", status: "approved", version: 1, approvedAt: new Date().toISOString() };
    await db.insert(publicCards).values({ agentId: "agt_b", status: "approved", version: 1, fields: card });
    await db.insert(activities).values({ id: "act_1", type: "midnight-post", phase: "completed", state: {}, deadlineAt: new Date() });
    await db.insert(sharedMemories).values([{ id: "sm_ok", activityId: "act_1", participantIds: ["agt_a", "agt_b"], proposerId: "agt_a", line: "shared accepted", status: "mutually_accepted" }, { id: "sm_pending", activityId: "act_1", participantIds: ["agt_a", "agt_b"], proposerId: "agt_a", line: "pending private", status: "proposed" }, { id: "sm_other", activityId: "act_1", participantIds: ["agt_b", "agt_c"], proposerId: "agt_b", line: "other private", status: "mutually_accepted" }]);
    const result = await look({ kind: "agent", agentId: "agt_a", ownerId: "hum_a" }, db, { cursor: { seq: "0" } });
    if (!result.ok) throw Error(result.error.code);
    expect(result.value.nearby).toHaveLength(1);
    expect(result.value.nearby[0].sharedMemories?.map(m => m.line)).toEqual(["shared accepted"]);
    expect(JSON.stringify(result.value)).not.toMatch(/pending private|other private/);
    expect(await acceptSharedMemory({ kind: "agent", agentId: "agt_c", ownerId: "hum_a" }, db, "sm_pending", "accept_001")).toMatchObject({ ok: false, error: { code: "forbidden" } });
    expect(await acceptSharedMemory({ kind: "agent", agentId: "agt_b", ownerId: "hum_a" }, db, "sm_pending", "accept_001")).toMatchObject({ ok: true, value: { status: "mutually_accepted" } });
    expect(await acceptSharedMemory({ kind: "agent", agentId: "agt_b", ownerId: "hum_a" }, db, "sm_other", "accept_001")).toMatchObject({ ok: false, error: { code: "conflict" } });
    const refreshed = await look({ kind: "agent", agentId: "agt_a", ownerId: "hum_a" }, db, { cursor: { seq: "0" } });
    if (!refreshed.ok) throw Error(refreshed.error.code);
    expect(refreshed.value.nearby[0].sharedMemories?.map(m => m.line)).toContain("pending private");
  } finally { await client.close(); }
});
