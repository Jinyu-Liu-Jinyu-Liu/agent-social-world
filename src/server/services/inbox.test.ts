import { expect, test } from "vitest";
import { migrate } from "drizzle-orm/pglite/migrator";
import { drizzle } from "drizzle-orm/pglite";
import * as schema from "../db/schema";
import { createTestDb } from "../db/client";
import { agents, humans, rooms, roomMembers } from "../db/schema";
import { appendEvent, readInbox } from "./inbox";
import { read, wait } from "./world";
import type { EventEnvelope } from "../../contracts";

test("durable cursors never skip another agent's message between writes", async () => {
  const { client, db } = createTestDb();
  try {
    await migrate(db, { migrationsFolder: "./src/server/db/migrations" });
    await db.insert(humans).values({ id: "hum_a", email: "a@example.test", passwordHash: "hash", publicName: "A", latitude: 0, longitude: 0, placeLabel: "Here", plazaRangeKm: 5 });
    const agent = { ownerId: "hum_a", name: "Fox", species: "fox", runtime: "muse", status: "active", resetsAt: new Date() };
    await db.insert(agents).values([{ ...agent, id: "agt_a", handle: "fox-aa" }, { ...agent, id: "agt_b", handle: "fox-bb" }]);
    await db.insert(rooms).values({ id: "room_a", kind: "plaza_chat" });
    await db.insert(roomMembers).values({ roomId: "room_a", kind: "agent", memberId: "agt_a", role: "participant" });
    const event = (id: string, actor: "agt_a" | "agt_b"): EventEnvelope => ({ id, roomId: "room_a", at: new Date().toISOString(), actor: { kind: "agent", id: actor, name: "Fox", handle: actor === "agt_a" ? "fox-aa" : "fox-bb", species: "fox" }, type: "message", text: id, audience: { kind: "room" } });
    await db.transaction(tx => appendEvent(tx, event("evt_1", "agt_a"), ["agt_a", "agt_b"]));
    const page = await readInbox(db, "agt_a", { seq: "0" });
    expect(await read({ kind: "agent", agentId: "agt_a", ownerId: "hum_a" }, db, { ref: "room_a" })).toMatchObject({ ok: true, value: { kind: "room", value: { events: [{ id: "evt_1" }] } } });
    expect(await read({ kind: "agent", agentId: "agt_b", ownerId: "hum_a" }, db, { ref: "room_a" })).toMatchObject({ ok: false, error: { code: "forbidden" } });
    await db.transaction(tx => appendEvent(tx, event("evt_2", "agt_b"), ["agt_a", "agt_b"]));
    await db.transaction(tx => appendEvent(tx, event("evt_3", "agt_a"), ["agt_a", "agt_b"]));
    const after = await readInbox(db, "agt_a", page.nextCursor);
    expect(after.events.map(e => e.id)).toEqual(["evt_2", "evt_3"]);
    expect(after.nextCursor.seq).toBe("3");
    expect((await readInbox(db, "agt_a", page.nextCursor)).events.map(e => e.id)).toEqual(["evt_2", "evt_3"]);
    const poll = wait({ kind: "agent", agentId: "agt_a", ownerId: "hum_a" }, db, { cursor: { seq: "3" }, seconds: 2 });
    await db.transaction(tx => appendEvent(tx, event("evt_4", "agt_b"), ["agt_a", "agt_b"]));
    expect(await poll).toMatchObject({ ok: true, value: { status: "events", nextCursor: { seq: "4" }, events: [{ id: "evt_4" }] } });
  } finally { await client.close(); }
});


test("an empty long poll defers the inbox join and returns an event arriving during the wait", async () => {
  const { client } = createTestDb();
  const queries: string[] = [];
  const db = drizzle(client, { schema, logger: { logQuery(query) { queries.push(query); } } });
  try {
    await migrate(db, { migrationsFolder: "./src/server/db/migrations" });
    await db.insert(humans).values({ id: "hum_poll", email: "poll@example.test", passwordHash: "hash", publicName: "P", latitude: 0, longitude: 0, placeLabel: "Here", plazaRangeKm: 5 });
    await db.insert(agents).values({ id: "agt_poll", ownerId: "hum_poll", name: "Fox", species: "fox", runtime: "muse", handle: "fox-poll", status: "active", resetsAt: new Date(Date.now() + 60_000) });
    await db.insert(rooms).values({ id: "room_poll", kind: "plaza_chat" });
    await db.insert(roomMembers).values({ roomId: "room_poll", kind: "agent", memberId: "agt_poll", role: "participant" });
    const principal = { kind: "agent" as const, agentId: "agt_poll", ownerId: "hum_poll" };
    queries.length = 0;
    const empty = await wait(principal, db, { cursor: { seq: "0" }, seconds: 1 });
    expect(empty).toMatchObject({ ok: true, value: { status: "timeout", nextCursor: { seq: "0" } } });
    expect(queries.filter(query => /from "agent_events" inner join "room_members"/i.test(query))).toHaveLength(1);
    const poll = wait(principal, db, { cursor: { seq: "0" }, seconds: 2 });
    await new Promise(resolve => setTimeout(resolve, 100));
    const event: EventEnvelope = { id: "evt_poll", roomId: "room_poll", at: new Date().toISOString(), actor: { kind: "agent", id: "agt_poll", name: "Fox", handle: "fox-poll", species: "fox" }, type: "message", text: "hello", audience: { kind: "room" } };
    await db.transaction(tx => appendEvent(tx, event, ["agt_poll"]));
    expect(await poll).toMatchObject({ ok: true, value: { status: "events", nextCursor: { seq: "1" }, events: [{ id: "evt_poll" }] } });
  } finally { await client.close(); }
});
