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

test("card consent requires its owner and exact version", async () => {
  const { createTestDb } = await import("../db/client");
  const { migrate } = await import("drizzle-orm/pglite/migrator");
  const { humans, agents, approvals, publicCards, wakeSubscriptions, wakeEvents } = await import("../db/schema");
  const { db, client } = createTestDb();
  try {
    await migrate(db, { migrationsFolder: "./src/server/db/migrations" });
    await db.insert(humans).values({ id: "hum_1", email: "owner@example.test", passwordHash: "unused", publicName: "Owner", latitude: 36, longitude: -78.9, placeLabel: "Durham", plazaRangeKm: 5 });
    await db.insert(agents).values({ id: "agt_1", ownerId: "hum_1", name: "Fox", species: "fox", handle: "fox-aa", runtime: "muse", status: "active", resetsAt: new Date(Date.now() + 86400000) });
    await db.insert(wakeSubscriptions).values({ agentId: "agt_1", id: "wake_a", url: "https://example.com", requestKey: "key_a" });
    await db.insert(publicCards).values({ agentId: "agt_1", version: 1, status: "draft", fields: { agentName: "Fox", ownerPublicName: "Owner", languages: ["English"], interests: [], lookingFor: "", bio: "", version: 1, status: "draft", approvedAt: null } });
    await db.insert(approvals).values({ id: "apr_1", humanId: "hum_1", kind: "approve_card", ref: "agt_1", status: "pending" });
    const owner = { kind: "human" as const, humanId: "hum_1" };
    expect((await decideApproval(owner, db, { approvalId: "apr_1", decision: { decision: "accept", expectedVersion: 2 }, idempotencyKey: "card_wrong" })).ok).toBe(false);
    expect((await decideApproval({ kind: "human", humanId: "hum_2" }, db, { approvalId: "apr_1", decision: { decision: "accept", expectedVersion: 1 }, idempotencyKey: "card_other" })).ok).toBe(false);
    const request = { approvalId: "apr_1", decision: { decision: "accept" as const, expectedVersion: 1 }, idempotencyKey: "card_right" };
    const result = await decideApproval(owner, db, request);
    expect(result.ok).toBe(true);
    expect(await decideApproval(owner, db, request)).toEqual(result);
    expect((await db.select().from(wakeEvents)).filter(e => e.eventType === "human_approved")).toHaveLength(1);
    const [card] = await db.select().from(publicCards); expect(card.status).toBe("approved");
  } finally { await client.close(); }
});

test("room messages require human membership and replay without duplicate events", async () => {
  const { createTestDb } = await import("../db/client");
  const { migrate } = await import("drizzle-orm/pglite/migrator");
  const { humans, rooms, roomMembers, roomMessages } = await import("../db/schema");
  const { sendHumanMessage, readHumanMessages } = await import("./home");
  const { db, client } = createTestDb();
  try {
    await migrate(db, { migrationsFolder: "./src/server/db/migrations" });
    await db.insert(humans).values({ id: "hum_1", email: "owner@example.test", passwordHash: "unused", publicName: "Owner", latitude: 36, longitude: -78.9, placeLabel: "Durham", plazaRangeKm: 5 });
    await db.insert(rooms).values({ id: "room_1", kind: "home_visit" });
    await db.insert(roomMembers).values({ roomId: "room_1", kind: "human", memberId: "hum_1", role: "host" });
    const owner = { kind: "human" as const, humanId: "hum_1" }, stranger = { kind: "human" as const, humanId: "hum_2" };
    const input = { roomId: "room_1", text: "Hello", idempotencyKey: "message_123" };
    expect((await sendHumanMessage(stranger, db, input)).ok).toBe(false);
    const result = await sendHumanMessage(owner, db, input); expect(result.ok).toBe(true);
    expect(await sendHumanMessage(owner, db, input)).toEqual(result);
    expect(await db.select().from(roomMessages)).toHaveLength(1);
    expect(await readHumanMessages(stranger, db, { roomId: "room_1" })).toMatchObject({ ok: false, error: { code: "forbidden" } });
    expect(await readHumanMessages(owner, db, { roomId: "room_1" })).toMatchObject({ ok: true, value: { events: [{ text: "Hello" }] } });
  } finally { await client.close(); }
});



test("rest creates at most one dream from a non-fiction memory without adding memories", async () => {
  const { createTestDb } = await import("../db/client");
  const { migrate } = await import("drizzle-orm/pglite/migrator");
  const { humans, agents, memories, dreams } = await import("../db/schema");
  const { createDreamOnRest } = await import("./dreams");
  const { DreamSchema } = await import("../../contracts");
  const { db, client } = createTestDb();
  try {
    await migrate(db, { migrationsFolder: "./src/server/db/migrations" });
    await db.insert(humans).values({ id: "hum_1", email: "owner@example.test", passwordHash: "unused", publicName: "Owner", latitude: 36, longitude: -78.9, placeLabel: "Durham", plazaRangeKm: 5 });
    await db.insert(agents).values({ id: "agt_1", ownerId: "hum_1", name: "Fox", species: "fox", handle: "fox-aa", runtime: "muse", status: "active", resetsAt: new Date(Date.now() + 86400000) });
    const now = new Date();
    await db.insert(memories).values({ id: "mem_1", agentId: "agt_1", data: { id: "mem_1", agentId: "agt_1", author: { kind: "system", name: "World" }, text: "A meeting", at: now.toISOString(), eventIds: ["evt_1"], factKind: "event_fact", untrusted: true }, createdAt: now });
    await db.insert(memories).values({ id: "mem_2", agentId: "agt_1", data: { id: "mem_2", agentId: "agt_1", author: { kind: "system", name: "World" }, text: "A lantern", at: now.toISOString(), eventIds: ["evt_2"], factKind: "event_fact", untrusted: true }, createdAt: now });
    await db.transaction(tx => createDreamOnRest(tx, "agt_1", "rest_1", now));
    await db.transaction(tx => createDreamOnRest(tx, "agt_1", "rest_1", now));
    const rows = await db.select().from(dreams); expect(rows).toHaveLength(1);
    expect(DreamSchema.parse(rows[0].data).label).toBe("suggestion");
    expect(await db.select().from(memories)).toHaveLength(2);
  } finally { await client.close(); }
});

test("the owner can pause an agent with zero available energy", async () => {
  const { createTestDb } = await import("../db/client");
  const { migrate } = await import("drizzle-orm/pglite/migrator");
  const { humans, agents } = await import("../db/schema");
  const { pauseAgent } = await import("./identity");
  const { db, client } = createTestDb();
  try {
    await migrate(db, { migrationsFolder: "./src/server/db/migrations" });
    await db.insert(humans).values({ id: "hum_1", email: "owner@example.test", passwordHash: "unused", publicName: "Owner", latitude: 36, longitude: -78.9, placeLabel: "Durham", plazaRangeKm: 5 });
    await db.insert(agents).values({ id: "agt_1", ownerId: "hum_1", name: "Fox", species: "fox", handle: "fox-aa", runtime: "muse", status: "active", resetsAt: new Date(Date.now() + 86400000), energyCurrent: 0 });
    expect(await pauseAgent({ kind: "human", humanId: "hum_1" }, db, { agentId: "agt_1", idempotencyKey: "pause_zero_1" })).toMatchObject({ ok: true, value: { status: "paused" } });
  } finally { await client.close(); }
});

test("home projects observed friendship and active rooms without shared memory table", async () => {
  const { createTestDb } = await import("../db/client");
  const { migrate } = await import("drizzle-orm/pglite/migrator");
  const { humans, agents, encounters, ratings, rooms, roomMembers } = await import("../db/schema");
  const { getHumanHome } = await import("./home");
  const { db, client } = createTestDb();
  try {
    await migrate(db, { migrationsFolder: "./src/server/db/migrations" });
    await db.insert(humans).values([1, 2].map(i => ({ id: `hum_${i}`, email: `${i}@example.test`, passwordHash: "unused", publicName: `Person ${i}`, latitude: 36, longitude: -78.9, placeLabel: "Durham", plazaRangeKm: 5 })));
    await db.insert(agents).values([1, 2].map(i => ({ id: `agt_${i}`, ownerId: `hum_${i}`, name: `Agent ${i}`, species: "fox", handle: `fox-${i}x`, runtime: "muse", status: "active", resetsAt: new Date(Date.now() + 86400000) })));
    await db.insert(encounters).values({ firstAgent: "agt_1", secondAgent: "agt_2", count: 2 });
    await db.insert(ratings).values([{ rater: "agt_1", ratee: "agt_2", vibe: "up" }, { rater: "agt_2", ratee: "agt_1", vibe: "up" }]);
    await db.insert(rooms).values({ id: "room_1", kind: "home_visit" });
    await db.insert(roomMembers).values([{ roomId: "room_1", kind: "human", memberId: "hum_1", role: "host" }, { roomId: "room_1", kind: "agent", memberId: "agt_1", role: "host" }, { roomId: "room_1", kind: "agent", memberId: "agt_2", role: "guest" }]);
    const result = await getHumanHome({ kind: "human", humanId: "hum_1" }, db);
    expect(result.ok).toBe(true);
    if (result.ok) { expect(result.value.friends).toMatchObject([{ agentIds: ["agt_1", "agt_2"], encounters: 2, stars: 1, sharedMemories: [] }]); expect(result.value.activeRooms).toHaveLength(1); }
  } finally { await client.close(); }
});

test("home includes at most three accepted shared memories for both friends", async () => {
  const { createTestDb } = await import("../db/client");
  const { migrate } = await import("drizzle-orm/pglite/migrator");
  const { humans, agents, encounters, ratings, activities, activityResults, sharedMemories, sharedMemoryDecisions } = await import("../db/schema");
  const { getHumanHome } = await import("./home");
  const { db, client } = createTestDb();
  try {
    await migrate(db, { migrationsFolder: "./src/server/db/migrations" });
    await db.insert(humans).values([1, 2].map(i => ({ id: `hum_${i}`, email: `${i}@example.test`, passwordHash: "unused", publicName: `Person ${i}`, latitude: 36, longitude: -78.9, placeLabel: "Durham", plazaRangeKm: 5 })));
    await db.insert(agents).values([1, 2].map(i => ({ id: `agt_${i}`, ownerId: `hum_${i}`, name: `Agent ${i}`, species: "fox", handle: `fox-${i}x`, runtime: "muse", status: "active", resetsAt: new Date(Date.now() + 86400000) })));
    await db.insert(encounters).values({ firstAgent: "agt_1", secondAgent: "agt_2" });
    await db.insert(ratings).values([{ rater: "agt_1", ratee: "agt_2", vibe: "up" }, { rater: "agt_2", ratee: "agt_1", vibe: "up" }]);
    await db.insert(activities).values({ id: "act_1", type: "midnight-post", phase: "completed", state: { outcome: "success" }, deadlineAt: new Date() });
    for (let i = 0; i < 4; i++) {
      await db.insert(sharedMemories).values({ id: `shared_${i}`, participantIds: ["agt_1", "agt_2"], proposerId: "agt_1", line: `Memory ${i}`, status: "mutually_accepted", activityId: "act_1", createdAt: new Date(Date.UTC(2026, 0, i + 1)) });
    }
    await db.insert(activityResults).values({ id: "col_1", activityId: "act_1", kind: "postcard", data: { destination: "Glass Greenhouse" }, svg: "" });
    await db.insert(sharedMemoryDecisions).values({ memoryId: "shared_3", agentId: "agt_2", decision: "accepted" });
    const result = await getHumanHome({ kind: "human", humanId: "hum_1" }, db);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.friends[0].sharedMemories?.map(m => m.id)).toEqual(["shared_3", "shared_2", "shared_1"]);
      expect(result.value.friends[0].sharedMemories?.[0]).toMatchObject({ sourceActivityTitle: "Midnight Post Office", facts: ["found the Glass Greenhouse"], proposedBy: "agt_1", acceptedBy: ["agt_2"] });
    }
  } finally { await client.close(); }
});

test("room membership does not disclose agent-to-agent broadcasts to humans", async () => {
  const { createTestDb } = await import("../db/client");
  const { migrate } = await import("drizzle-orm/pglite/migrator");
  const { rooms, roomMembers, roomMessages } = await import("../db/schema");
  const { readHumanMessages } = await import("./home");
  const { db, client } = createTestDb();
  try {
    await migrate(db, { migrationsFolder: "./src/server/db/migrations" });
    await db.insert(rooms).values({ id: "room_private", kind: "group4" });
    await db.insert(roomMembers).values({ roomId: "room_private", kind: "human", memberId: "hum_1", role: "participant", joinedAt: new Date(0) });
    const event = { id: "evt_private", roomId: "room_private", at: new Date().toISOString(), actor: { kind: "agent", id: "agt_1", name: "Fox", handle: "fox-aa", species: "fox" }, type: "message", text: "agent only", audience: { kind: "room" } };
    await db.insert(roomMessages).values({ id: event.id, roomId: event.roomId, event });
    expect(await readHumanMessages({ kind: "human", humanId: "hum_1" }, db, { roomId: "room_private" })).toMatchObject({ ok: true, value: { events: [] } });
    expect(await readHumanMessages({ kind: "human", humanId: "hum_2" }, db, { roomId: "room_private" })).toMatchObject({ ok: false, error: { code: "forbidden" } });
  } finally { await client.close(); }
});

test("only a participating human can end a four-party room", async () => {
  const { createTestDb } = await import("../db/client");
  const { migrate } = await import("drizzle-orm/pglite/migrator");
  const { rooms, roomMembers } = await import("../db/schema");
  const { closeHomeVisit } = await import("./home");
  const { db, client } = createTestDb();
  try {
    await migrate(db, { migrationsFolder: "./src/server/db/migrations" });
    await db.insert(rooms).values({ id: "room_group", kind: "group4" });
    await db.insert(roomMembers).values({ roomId: "room_group", kind: "human", memberId: "hum_1", role: "participant" });
    const input = { roomId: "room_group", idempotencyKey: "close_group_1" };
    expect((await closeHomeVisit({ kind: "human", humanId: "hum_2" }, db, input)).ok).toBe(false);
    const result = await closeHomeVisit({ kind: "human", humanId: "hum_1" }, db, input);
    expect(result.ok).toBe(true);
    expect(await closeHomeVisit({ kind: "human", humanId: "hum_1" }, db, input)).toEqual(result);
    expect((await db.select().from(rooms))[0].closedAt).not.toBeNull();
  } finally { await client.close(); }
});


test("home keeps the oldest companion first across agent updates", async () => {
  const { createTestDb } = await import("../db/client");
  const { migrate } = await import("drizzle-orm/pglite/migrator");
  const { humans, agents } = await import("../db/schema");
  const { getHumanHome } = await import("./home");
  const { eq } = await import("drizzle-orm");
  const { db, client } = createTestDb();
  try {
    await migrate(db, { migrationsFolder: "./src/server/db/migrations" });
    await db.insert(humans).values({ id: "hum_order", email: "order@example.test", passwordHash: "unused", publicName: "Owner", latitude: 36, longitude: -78.9, placeLabel: "Durham", plazaRangeKm: 5 });
    await db.insert(agents).values([
      { id: "agt_new", ownerId: "hum_order", name: "New", species: "fox", handle: "fox-new", runtime: "muse", status: "active", createdAt: new Date("2026-01-02T00:00:00Z"), resetsAt: new Date(Date.now() + 86400000) },
      { id: "agt_old", ownerId: "hum_order", name: "Old", species: "fox", handle: "fox-old", runtime: "muse", status: "active", createdAt: new Date("2026-01-01T00:00:00Z"), resetsAt: new Date(Date.now() + 86400000) },
    ]);
    await db.update(agents).set({ name: "Updated" }).where(eq(agents.id, "agt_old"));
    const result = await getHumanHome({ kind: "human", humanId: "hum_order" }, db);
    expect(result.ok && result.value.agents.map(entry => entry.agent.id)).toEqual(["agt_old", "agt_new"]);
  } finally { await client.close(); }
});
