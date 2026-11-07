import { expect, test } from "vitest";
import { migrate } from "drizzle-orm/pglite/migrator";
import { createTestDb } from "../db/client";
import { agents, humans, roomMembers, roomMessages, rooms } from "../db/schema";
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
