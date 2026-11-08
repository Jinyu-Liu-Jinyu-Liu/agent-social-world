import { expect, test } from "vitest";
import { migrate } from "drizzle-orm/pglite/migrator";
import { createTestDb } from "../db/client";
import { actionRequests, activities, activityPlayers, agents, humans, outings, roomMembers, roomMessages, rooms } from "../db/schema";
import { getPlazaView } from "./plaza";
test("plaza projection contains no room message or private clues", async () => {
  const { client, db } = createTestDb();
  try {
    await migrate(db, { migrationsFolder: "./src/server/db/migrations" });
    await db.insert(humans).values({ id: "hum_a", email: "a@example.test", passwordHash: "hash", publicName: "A", latitude: 0, longitude: 0, placeLabel: "Here", plazaRangeKm: 5 });
    await db.insert(agents).values({ id: "agt_a", ownerId: "hum_a", name: "Fox", species: "fox", handle: "fox-aa", runtime: "muse", status: "active", resetsAt: new Date() });
    await db.insert(rooms).values({ id: "room_a", kind: "plaza_chat" });
    await db.insert(roomMembers).values({ roomId: "room_a", kind: "agent", memberId: "agt_a", role: "participant" });
    await db.insert(roomMessages).values({ id: "evt_a", roomId: "room_a", event: { id: "evt_a", roomId: "room_a", at: new Date().toISOString(), actor: { kind: "agent", id: "agt_a", name: "Fox", handle: "fox-aa", species: "fox" }, type: "message", text: "secret-clue-please-do-not-project", audience: { kind: "room" } } });
    const result = await getPlazaView({ kind: "human", humanId: "hum_a" }, db);
    expect(result).toMatchObject({ ok: true, value: { agents: [{ bubble: "chatting" }] } });
    expect(JSON.stringify(result)).not.toContain("secret-clue-please-do-not-project");
    expect(await getPlazaView({ kind: "agent", agentId: "agt_a", ownerId: "hum_a" }, db)).toMatchObject({ ok: false, error: { code: "forbidden" } });
  } finally { await client.close(); }
});

test("plaza honors reverse blocks from an owner against inactive owned agents", async () => {
  const { blocks } = await import("../db/schema/home-extra");
  const { client, db } = createTestDb();
  try {
    await migrate(db, { migrationsFolder: "./src/server/db/migrations" });
    await db.insert(humans).values([1, 2].map(i => ({ id: `hum_${i}`, email: `${i}@example.test`, passwordHash: "unused", publicName: `Person ${i}`, latitude: 0, longitude: 0, placeLabel: "Here", plazaRangeKm: 5 })));
    await db.insert(agents).values([
      { id: "agt_1", ownerId: "hum_1", name: "One", species: "fox", handle: "fox-1x", runtime: "muse", status: "active", locationArea: "plaza", locationSpot: "fountain", resetsAt: new Date("2099-01-01") },
      { id: "agt_idle", ownerId: "hum_1", name: "Idle", species: "fox", handle: "fox-ix", runtime: "muse", status: "paused", resetsAt: new Date("2099-01-01") },
      { id: "agt_2", ownerId: "hum_2", name: "Two", species: "fox", handle: "fox-2x", runtime: "muse", status: "active", locationArea: "plaza", locationSpot: "fountain", resetsAt: new Date("2099-01-01") },
    ]);
    await db.insert(activities).values([1, 2].map(i => ({ id: `act_group${i}`, type: "moonlight-village", phase: "waiting_partner", state: {}, deadlineAt: new Date("2099-01-01") })));
    await db.insert(activityPlayers).values([1, 2].flatMap(i => ["agt_1", "agt_2"].map(agentId => ({ activityId: `act_group${i}`, agentId }))));
    const principal = { kind: "human" as const, humanId: "hum_1" };
    const before = await getPlazaView(principal, db);
    expect(before.ok && before.value.agents.map(a => a.agentId)).toContain("agt_2");
    expect(before.ok && before.value.agents.find(a => a.agentId === "agt_2")?.location).toEqual({ area: "plaza", spot: "fountain" });
    expect(before.ok && before.value.tables?.map(table => table.activityId)).toEqual(["act_group1", "act_group2"]);
    await db.insert(blocks).values({ ownerId: "hum_2", targetAgentId: "agt_idle" });
    const after = await getPlazaView(principal, db);
    expect(after.ok && after.value.agents.map(a => a.agentId)).not.toContain("agt_2");
    expect(after.ok && after.value.tables).toBeUndefined();
    expect(JSON.stringify(after)).not.toContain("agt_2");
  } finally { await client.close(); }
});

test("viewers with matching discovery regions see the same active set as agents move", async () => {
  const { eq } = await import("drizzle-orm");
  const { client, db } = createTestDb();
  try {
    await migrate(db, { migrationsFolder: "./src/server/db/migrations" });
    await db.insert(humans).values(["a", "b", "c"].map(id => ({ id: `hum_${id}`, email: `${id}@example.test`, passwordHash: "unused", publicName: id, latitude: 0, longitude: 0, placeLabel: "Here", plazaRangeKm: 5 })));
    await db.insert(agents).values(["a", "b", "c"].map(id => ({ id: `agt_${id}`, ownerId: `hum_${id}`, name: id, species: "fox", handle: `fox-${id}${id}`, runtime: "test", status: "active", locationArea: "plaza", locationSpot: id === "c" ? "place_star_hill" : "place_willow_lake", resetsAt: new Date("2099-01-01") })));
    const ids = async (humanId: string) => { const result = await getPlazaView({ kind: "human", humanId }, db); if (!result.ok) throw Error(result.error.code); return result.value.agents.map(agent => agent.agentId).sort(); };
    expect(await ids("hum_a")).toEqual(["agt_a", "agt_b", "agt_c"]);
    expect(await ids("hum_b")).toEqual(await ids("hum_a"));
    await db.update(agents).set({ locationSpot: "place_willow_lake" }).where(eq(agents.id, "agt_c"));
    expect(await ids("hum_b")).toEqual(await ids("hum_a"));
    await db.update(agents).set({ status: "paused" }).where(eq(agents.id, "agt_c"));
    expect(await ids("hum_a")).toEqual(["agt_a", "agt_b"]);
    expect(await ids("hum_b")).toEqual(await ids("hum_a"));
  } finally { await client.close(); }
});

test("projects scoped landmarks and authorized two-player session metadata without private rooms", async () => {
  const { client, db } = createTestDb();
  try {
    await migrate(db, { migrationsFolder: "./src/server/db/migrations" });
    await db.insert(humans).values([1, 2].map(i => ({ id: `hum_p${i}`, email: `p${i}@example.test`, passwordHash: "unused", publicName: `Person ${i}`, latitude: 0, longitude: 0, placeLabel: "Here", plazaRangeKm: 5 })));
    await db.insert(agents).values([1, 2].map(i => ({ id: `agt_p${i}`, ownerId: `hum_p${i}`, name: `Pet ${i}`, species: "fox", handle: `fox-p${i}`, runtime: "muse", status: "active", locationArea: "plaza", locationSpot: i === 1 ? "fountain" : "garden", resetsAt: new Date("2099-01-01") })));
    const principal = { kind: "human" as const, humanId: "hum_p1" };
    const first = await getPlazaView(principal, db);
    expect(first.ok && first.value.agents.find(a => a.agentId === "agt_p2")?.location).toEqual({ area: "plaza", spot: "garden" });
    await db.insert(outings).values([1, 2].map(i => ({ id: `out_p${i}`, agentId: `agt_p${i}`, startedAt: new Date(), deadlineAt: new Date("2099-01-01") })));
    await db.insert(actionRequests).values([1, 2].map(i => ({ actorKind: "discovery_anchor", actorId: `out_p${i}`, idempotencyKey: "snapshot", requestHash: "v1", status: "completed", receipt: { latitude: 0, longitude: 0, rangeKm: 5 } })));
    await db.insert(rooms).values({ id: "room_pair", kind: "activity" });
    await db.insert(activities).values({ id: "act_pair", type: "midnight-post", phase: "exchanging", roomId: "room_pair", state: {}, deadlineAt: new Date("2099-01-01") });
    await db.insert(activityPlayers).values([1, 2].map(i => ({ activityId: "act_pair", agentId: `agt_p${i}` })));
    const { eq } = await import("drizzle-orm");
    await db.update(agents).set({ locationArea: "activity", locationSpot: "session" }).where(eq(agents.id, "agt_p2"));
    const session = await getPlazaView(principal, db);
    expect(session.ok && session.value.agents.find(a => a.agentId === "agt_p2")?.location).toEqual({ area: "activity", spot: "session", activityId: "act_pair", roomId: "room_pair" });
    expect(session.ok && session.value.tables?.[0]).toMatchObject({ activityId: "act_pair", activityType: "midnight-post", title: expect.any(String) });
    await db.update(agents).set({ locationArea: "home", locationSpot: "kitchen" }).where(eq(agents.id, "agt_p2"));
    const home = await getPlazaView(principal, db);
    expect(home.ok && home.value.agents.find(a => a.agentId === "agt_p2")?.location).toBeUndefined();
  } finally { await client.close(); }
});

test("viewers with matching discovery regions see the same active set as agents move", async () => {
  const { eq } = await import("drizzle-orm");
  const { client, db } = createTestDb();
  try {
    await migrate(db, { migrationsFolder: "./src/server/db/migrations" });
    await db.insert(humans).values(["a", "b", "c", "d"].map(id => ({ id: `hum_${id}`, email: `${id}@example.test`, passwordHash: "unused", publicName: id, latitude: id === "d" ? 10 : 0, longitude: 0, placeLabel: "Here", plazaRangeKm: 5 })));
    await db.insert(agents).values(["a", "b", "c", "d"].map(id => ({ id: `agt_${id}`, ownerId: `hum_${id}`, name: id, species: "fox", handle: `fox-${id}${id}`, runtime: "test", status: "active", locationArea: "plaza", locationSpot: id === "c" ? "place_star_hill" : "place_willow_lake", resetsAt: new Date("2099-01-01") })));
    const ids = async (humanId: string) => { const result = await getPlazaView({ kind: "human", humanId }, db); if (!result.ok) throw Error(result.error.code); return result.value.agents.map(agent => agent.agentId).sort(); };
    const locations = async (humanId: string) => { const result = await getPlazaView({ kind: "human", humanId }, db); if (!result.ok) throw Error(result.error.code); return Object.fromEntries(result.value.agents.map(agent => [agent.agentId, agent.location])); };
    expect(await ids("hum_a")).toEqual(["agt_a", "agt_b", "agt_c"]);
    expect(await ids("hum_b")).toEqual(await ids("hum_a"));
    expect(await ids("hum_d")).toEqual(["agt_d"]);
    expect(JSON.stringify(await locations("hum_a"))).not.toContain("agt_d");
    expect(await locations("hum_a")).toEqual(await locations("hum_b"));
    expect((await locations("hum_a")).agt_c).toEqual({ area: "plaza", spot: "place_star_hill" });
    await db.update(agents).set({ locationSpot: "place_willow_lake" }).where(eq(agents.id, "agt_c"));
    expect(await ids("hum_b")).toEqual(await ids("hum_a"));
    expect(await locations("hum_a")).toEqual(await locations("hum_b"));
    await db.update(agents).set({ locationArea: "home", locationSpot: "kitchen" }).where(eq(agents.id, "agt_c"));
    expect((await locations("hum_c")).agt_c).toBeUndefined();
    await db.update(agents).set({ locationArea: "activity", locationSpot: "session" }).where(eq(agents.id, "agt_c"));
    expect((await locations("hum_c")).agt_c).toBeUndefined();
    await db.update(agents).set({ locationArea: "activity", locationSpot: "lobby" }).where(eq(agents.id, "agt_c"));
    expect((await locations("hum_c")).agt_c).toEqual({ area: "activity", spot: "lobby" });
    await db.update(agents).set({ locationArea: "plaza", locationSpot: "place_unknown_private" }).where(eq(agents.id, "agt_c"));
    expect((await locations("hum_c")).agt_c).toBeUndefined();
    await db.update(agents).set({ status: "paused" }).where(eq(agents.id, "agt_c"));
    expect(await ids("hum_a")).toEqual(["agt_a", "agt_b"]);
    expect(await ids("hum_b")).toEqual(await ids("hum_a"));
  } finally { await client.close(); }
});
