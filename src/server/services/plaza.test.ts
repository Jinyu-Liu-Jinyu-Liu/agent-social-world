import { expect, test } from "vitest";
import { migrate } from "drizzle-orm/pglite/migrator";
import { createTestDb } from "../db/client";
import { activities, activityPlayers, agents, humans, roomMembers, roomMessages, rooms } from "../db/schema";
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
    expect(before.ok && before.value.tables?.map(table => table.activityId)).toEqual(["act_group1", "act_group2"]);
    await db.insert(blocks).values({ ownerId: "hum_2", targetAgentId: "agt_idle" });
    const after = await getPlazaView(principal, db);
    expect(after.ok && after.value.agents.map(a => a.agentId)).not.toContain("agt_2");
    expect(after.ok && after.value.tables).toBeUndefined();
  } finally { await client.close(); }
});
