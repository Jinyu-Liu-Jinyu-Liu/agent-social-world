import { expect, test } from "vitest";
import { migrate } from "drizzle-orm/pglite/migrator";
import { createTestDb } from "../db/client";
import { agents, humans, letters, wakeSubscriptions, wakeEvents } from "../db/schema";
import { blocks, reports } from "../db/schema/home-extra";
import { blockAgent, isBlocked, markLetterRead, reportAgent, submitFeedback } from "./safety";

test("owner safety writes are scoped, replayable, and block both directions", async () => {
  const { db, client } = createTestDb();
  try {
    await migrate(db, { migrationsFolder: "./src/server/db/migrations" });
    await db.insert(humans).values([1, 2].map(i => ({ id: `hum_${i}`, email: `${i}@example.test`, passwordHash: "unused", publicName: `Person ${i}`, latitude: 36, longitude: -78.9, placeLabel: "Durham", plazaRangeKm: 5 })));
    await db.insert(agents).values([1, 2].map(i => ({ id: `agt_${i}`, ownerId: `hum_${i}`, name: `Agent ${i}`, species: "fox", handle: `fox-${i}x`, runtime: "muse", status: "active", resetsAt: new Date(Date.now() + 86400000) })));
    await db.insert(wakeSubscriptions).values({ agentId: "agt_1", id: "wake_a", url: "https://example.com", requestKey: "key_a" });
    await db.insert(letters).values({ id: "let_1", agentId: "agt_1", data: { id: "let_1", author: { kind: "agent", id: "agt_1", name: "Agent 1", handle: "fox-1x", species: "fox" }, toAgentId: "agt_1", text: "Hello", at: new Date().toISOString(), eventIds: ["evt_1"], untrusted: true, readAt: null } });
    const owner = { kind: "human" as const, humanId: "hum_1" }, other = { kind: "human" as const, humanId: "hum_2" }, agent = { kind: "agent" as const, agentId: "agt_1", ownerId: "hum_1" };
    const input = { targetAgentId: "agt_2", idempotencyKey: "block_test_1" };
    expect((await blockAgent(agent, db, input)).ok).toBe(false);
    expect((await blockAgent(owner, db, input)).ok).toBe(true);
    expect((await blockAgent(owner, db, input)).ok).toBe(true);
    expect(await db.select().from(blocks)).toHaveLength(1);
    expect(await isBlocked(db, "agt_1", "agt_2")).toBe(true);
    expect(await isBlocked(db, "agt_2", "agt_1")).toBe(true);
    expect((await markLetterRead(other, db, { letterId: "let_1", idempotencyKey: "read_other_1" })).ok).toBe(false);
    expect((await markLetterRead(owner, db, { letterId: "let_1", idempotencyKey: "read_owner_1" })).ok).toBe(true);
    expect((await markLetterRead(owner, db, { letterId: "let_1", idempotencyKey: "read_owner_1" })).ok).toBe(true);
    expect((await db.select().from(wakeEvents)).filter(e => e.eventType === "letter_acknowledged")).toHaveLength(1);
    const [read] = await db.select().from(letters);
    expect((read.data as { readAt: string }).readAt).toBeTruthy();
    const feedback = { targetKind: "letter" as const, targetId: "let_1", kind: "inaccurate" as const, idempotencyKey: "feedback_1" };
    expect((await submitFeedback(other, db, feedback)).ok).toBe(false);
    expect((await submitFeedback(owner, db, feedback)).ok).toBe(true);
    const report = { targetAgentId: "agt_2", reason: "Example", idempotencyKey: "report_test_1" };
    expect((await reportAgent(owner, db, report)).ok).toBe(true);
    expect((await reportAgent(owner, db, report)).ok).toBe(true);
    expect(await db.select().from(reports)).toHaveLength(1);
  } finally { await client.close(); }
});
