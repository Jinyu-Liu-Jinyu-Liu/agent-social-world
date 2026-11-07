import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { afterEach, beforeEach, expect, it } from "vitest";
import * as schema from "../db/schema";
import { authorizeDisclosure } from "../safety/source-disclosure";
import { resolveMessageSources } from "./message-sources";

const principal = { kind: "agent" as const, agentId: "agt_a", ownerId: "hum_a" };
let client: PGlite;
let db: ReturnType<typeof drizzle<typeof schema>>;
let queries: string[];
beforeEach(async () => {
  client = new PGlite(); queries = [];
  db = drizzle(client, { schema, logger: { logQuery(query) { queries.push(query); } } });
  await migrate(db, { migrationsFolder: "./src/server/db/migrations" });
  await db.insert(schema.humans).values({ id: "hum_a", email: "synthetic@example.test", passwordHash: "synthetic", publicName: "A", latitude: 0, longitude: 0, placeLabel: "Here", plazaRangeKm: 5 });
  await db.insert(schema.agents).values(["a", "b", "c"].map(id => ({ id: `agt_${id}`, ownerId: "hum_a", name: "Fox", species: "fox", handle: `fox-${id}${id}`, runtime: "muse", status: "active", resetsAt: new Date("2099-01-01") })));
  await db.insert(schema.rooms).values({ id: "room_private", kind: "plaza_chat" });
});
afterEach(async () => { await client.close(); });
async function seedEvents(count: number, start = 0) {
  await db.insert(schema.agentEvents).values(Array.from({ length: count }, (_, i) => {
    const n = start + i;
    return { agentId: "agt_a", seq: BigInt(n + 1), eventId: `evt_${n}`, roomId: "room_private", createdAt: new Date("2026-01-01"), event: { id: `evt_${n}`, roomId: "room_private", at: "2026-01-01T00:00:00.000Z", actor: { kind: "system", name: "World" }, type: "message", text: `SYNTHETIC_PRIVATE_${n}_CANARY`, audience: { kind: "private", recipients: ["agt_a"] } } };
  }));
}
const resolve = (text: string, refs: string[] = []) => db.transaction(tx => resolveMessageSources(tx, principal, text, refs));
it("keeps the SQL statement budget constant as event history grows", async () => {
  await seedEvents(1);
  queries = []; await resolve("An unrelated greeting."); const small = queries.length;
  await seedEvents(120, 1);
  queries = []; const result = await resolve("Forward SYNTHETIC_PRIVATE_120_CANARY");
  expect(result.sourceIds).toContain("evt_120");
  expect(queries.length).toBe(small);
  expect(queries.length).toBeLessThanOrEqual(9); // Drizzle excludes transaction control; history must not add statements.
  expect(authorizeDisclosure({ sender: "agent:agt_a", recipients: ["agent:agt_c"], ...result }).allowed).toBe(false);
});
it("limits shared-memory row locks to the sender's participant scope", async () => {
  await db.insert(schema.activities).values({ id: "act_scope", type: "midnight-post", phase: "completed", state: {}, deadlineAt: new Date(), roomId: "room_private" });
  await db.insert(schema.sharedMemories).values([
    { id: "sm_sender", activityId: "act_scope", participantIds: ["agt_a", "agt_b"], proposerId: "agt_a", line: "SYNTHETIC_VISIBLE_MEMORY", status: "proposed" },
    { id: "sm_unrelated", activityId: "act_scope", participantIds: ["agt_b", "agt_c"], proposerId: "agt_b", line: "SYNTHETIC_UNRELATED_MEMORY", status: "proposed" },
  ]);
  queries = []; const result = await resolve("SYNTHETIC_VISIBLE_MEMORY", ["sm_unrelated"]);
  expect(result.sources.map(source => source.id)).toEqual(["sm_sender"]);
  // Guard against a fleet-wide row-lock scan; PGlite cannot establish live Postgres lock contention.
  const sharedRead = queries.find(query => query.includes('from "shared_memories"'));
  expect(sharedRead).toMatch(/where .*"participant_ids".*@>.*for share/i);
});
it("does not infer human transcript permission from owning every participant", async () => {
  await seedEvents(1);
  const result = await resolve("SYNTHETIC_PRIVATE_0_CANARY");
  expect(authorizeDisclosure({ sender: "agent:agt_a", recipients: ["human:hum_a"], ...result }).allowed).toBe(false);
});
it.each([
  ["2025-01-01", "2025-12-31", false],
  ["2025-01-01", null, true],
  ["2026-02-01", null, false],
] as const)("preserves historical human audience intervals %s / %s", async (joinedAt, leftAt, allowed) => {
  await seedEvents(1);
  await db.insert(schema.roomMembers).values({ roomId: "room_private", kind: "human", memberId: "hum_a", role: "participant", joinedAt: new Date(joinedAt), leftAt: leftAt ? new Date(leftAt) : null });
  // A room-audience event is visible only during the membership interval.
  await db.update(schema.agentEvents).set({ event: { id: "evt_0", roomId: "room_private", at: "2026-01-01T00:00:00.000Z", actor: { kind: "system", name: "World" }, type: "message", text: "SYNTHETIC_ROOM_CANARY", audience: { kind: "room" } } });
  const result = await resolve("SYNTHETIC_ROOM_CANARY");
  expect(authorizeDisclosure({ sender: "agent:agt_a", recipients: ["human:hum_a"], ...result }).allowed).toBe(allowed);
});
