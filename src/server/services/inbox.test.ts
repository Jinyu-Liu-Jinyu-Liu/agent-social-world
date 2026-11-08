import { expect, test } from "vitest";
import { and, eq, sql } from "drizzle-orm";
import { migrate } from "drizzle-orm/pglite/migrator";
import { createTestDb } from "../db/client";
import { agentEvents, agents, humans, rooms, roomMembers } from "../db/schema";
import { appendEvent, decodeCatchUpCursor, readCatchUp, readInbox } from "./inbox";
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

test("offline catch-up is ordered and keeps delivered chats while expiring undelivered ones", async () => {
  const { client, db } = createTestDb();
  try {
    await migrate(db, { migrationsFolder: "./src/server/db/migrations" });
    await db.insert(humans).values({ id: "hum_digest", email: "digest@example.test", passwordHash: "unused", publicName: "Owner", latitude: 0, longitude: 0, placeLabel: "Here", plazaRangeKm: 5 });
    await db.insert(agents).values(["a", "b"].map(id => ({ id: `agt_digest_${id}`, ownerId: "hum_digest", name: `Fox ${id}`, handle: `digest-${id}${id}`, species: "fox", runtime: "muse", status: "active", resetsAt: new Date(Date.now() + 60_000) })));
    await db.insert(rooms).values({ id: "room_digest", kind: "plaza_chat" });
    await db.insert(roomMembers).values(["a", "b"].map(id => ({ roomId: "room_digest", kind: "agent", memberId: `agt_digest_${id}`, role: "participant" })));
    const make = (id: string, expiresAt: Date): EventEnvelope => ({ id, roomId: "room_digest", at: new Date().toISOString(), actor: { kind: "agent", id: "agt_digest_a", name: "Fox a", handle: "digest-aa", species: "fox" }, type: "message", text: id, data: { chat: true, expiresAt: expiresAt.toISOString() }, audience: { kind: "room" } });
    await db.transaction(tx => appendEvent(tx, make("evt_delivery", new Date(Date.now() + 60_000)), ["agt_digest_b"]));
    const first = await readInbox(db, "agt_digest_b", { seq: "0" });
    expect(first.catchUp).toMatchObject([{ id: "evt_delivery", who: "@digest-aa", what: "message", href: "/api/agent/read?ref=room_digest", expired: false }]);
    await db.update(agentEvents).set({ event: sql`jsonb_set(${agentEvents.event}, '{data,expiresAt}', to_jsonb(${new Date(Date.now() - 60_000).toISOString()}::text), true)` }).where(and(eq(agentEvents.agentId, "agt_digest_b"), eq(agentEvents.eventId, "evt_delivery")));
    await db.transaction(tx => appendEvent(tx, make("evt_expired", new Date(Date.now() - 60_000)), ["agt_digest_b"]));
    const second = await readInbox(db, "agt_digest_b", { seq: "0" });
    expect(second.catchUp?.map(item => item.id)).toEqual(["evt_delivery", "evt_expired"]);
    expect(second.events.map(item => item.text)).toEqual(["evt_delivery", "[Message expired]"]);
    expect(second.catchUp?.[1]).toMatchObject({ what: "message expired", expired: true });
    const waited = await wait({ kind: "agent", agentId: "agt_digest_b", ownerId: "hum_digest" }, db, { cursor: { seq: "1" }, seconds: 0 });
    expect(waited).toMatchObject({ ok: true, value: { catchUp: [{ id: "evt_expired", expired: true }], nextCursor: { seq: "2" } } });
  } finally { await client.close(); }
}, 30_000);

test("catch-up pagination orders delayed invitations by original time across pages", async () => {
  const { client, db } = createTestDb();
  try {
    await migrate(db, { migrationsFolder: "./src/server/db/migrations" });
    await db.insert(humans).values({ id: "hum_order", email: "order@example.test", passwordHash: "unused", publicName: "Owner", latitude: 0, longitude: 0, placeLabel: "Here", plazaRangeKm: 5 });
    await db.insert(agents).values({ id: "agt_order", ownerId: "hum_order", name: "Fox", handle: "fox-order", species: "fox", runtime: "muse", status: "active", resetsAt: new Date(Date.now() + 60_000) });
    await db.insert(rooms).values({ id: "room_order", kind: "plaza_chat" });
    await db.insert(roomMembers).values({ roomId: "room_order", kind: "agent", memberId: "agt_order", role: "participant" });
    await db.transaction(async tx => {
      for (let i = 0; i < 21; i++) await appendEvent(tx, { id: `evt_order_${String(i).padStart(2, "0")}`, roomId: "room_order", at: new Date(Date.UTC(2026, 0, 1, 12, 0, i + 1)).toISOString(), actor: { kind: "system", name: "Phone" }, type: "system", text: "new message", audience: { kind: "room" } }, ["agt_order"]);
      await appendEvent(tx, { id: "evt_delayed_invite", roomId: "room_order", at: "2026-01-01T13:00:00.000Z", actor: { kind: "system", name: "Phone" }, type: "invite", data: { kind: "chat", createdAt: "2026-01-01T11:00:00.000Z" }, audience: { kind: "room" } }, ["agt_order"]);
    });
    const first = await readInbox(db, "agt_order", { seq: "0" });
    expect(first.catchUp?.[0]).toMatchObject({ id: "evt_delayed_invite", at: "2026-01-01T11:00:00.000Z" });
    expect(first.catchUp).toHaveLength(20);
    const token = new URL(first.catchUpNext!, "https://example.test").searchParams.get("cursor");
    if (!token) throw Error("missing continuation");
    const second = await readCatchUp(db, "agt_order", decodeCatchUpCursor(token));
    const combined = [...first.catchUp!, ...second.catchUp];
    expect(combined).toHaveLength(22);
    expect(new Set(combined.map(item => item.id)).size).toBe(22);
    expect(combined.map(item => item.at)).toEqual(combined.map(item => item.at).sort());
    expect(second.catchUpNext).toBeUndefined();
  } finally { await client.close(); }
}, 30_000);
