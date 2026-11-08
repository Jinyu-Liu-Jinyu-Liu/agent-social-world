import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { expect, test, vi } from "vitest";
vi.stubEnv("ASW_WEATHER_OFFLINE", "1");
import * as schema from "../db/schema";
import { look, wait } from "./world";
import { inboxHead } from "./world-performance";
import { appendEvent } from "./inbox";

const principal = { kind: "agent" as const, agentId: "agt_a", ownerId: "hum_a" };

async function fixture() {
  const client = new PGlite();
  let count = 0;
  let onQuery: ((query: string) => void) | undefined;
  const db = drizzle(client, { schema, logger: { logQuery(query) { count++; onQuery?.(query); } } });
  await migrate(db, { migrationsFolder: "./src/server/db/migrations" });
  await db.insert(schema.humans).values({ id: "hum_a", email: "a@example.test", passwordHash: "hash", publicName: "A", latitude: 0, longitude: 0, placeLabel: "Here", plazaRangeKm: 5 });
  await db.insert(schema.agents).values({ id: "agt_a", ownerId: "hum_a", name: "Fox", species: "fox", handle: "fox-aa", runtime: "muse", status: "active", resetsAt: new Date("2099-01-01T00:00:00Z") });
  return { client, db, reset: () => { count = 0; }, count: () => count, onQuery: (callback: (query: string) => void) => { onQuery = callback; } };
}

test("seeded look and wait responses", async () => {
  const f = await fixture();
  try {
    const scene = await look(principal, f.db, { cursor: { seq: "0" } });
    if (!scene.ok) throw Error(scene.error.code);
    const normalized = { ...scene.value, sceneId: "<scene>", now: "<now>", expiresAt: "<expires>", notices: scene.value.notices.map(notice => notice.message.startsWith("Weather unknown in ") ? { ...notice, message: "Weather unknown in your region, <local period>" } : notice) };
    expect(normalized).toMatchSnapshot();
    expect(await wait(principal, f.db, { cursor: { seq: "0" }, seconds: 0 })).toMatchSnapshot();
  } finally { await f.client.close(); }
});

test("warm look and idle tick statement budgets", async () => {
  const f = await fixture();
  try {
    await look(principal, f.db, { cursor: { seq: "0" } });
    f.reset();
    const queries: string[] = [];
    f.onQuery(query => queries.push(query));
    await look(principal, f.db, { cursor: { seq: "0" } });
    // Weather added the 47th read to the former 46-query budget; timed travel adds three more.
    expect(queries.some(query => query.includes('"place_label"') && query.includes('"timezone"') && query.includes('from "humans"'))).toBe(true);
    expect(f.count()).toBe(53); // One indexed lookup checks for co-located housemates.
    f.reset();
    expect(await inboxHead(f.db, principal.agentId)).toBe(0n);
    expect(f.count()).toBe(1);
  } finally { await f.client.close(); }
});

test("delivers a committed event to a waiting agent within 400 ms", async () => {
  const f = await fixture();
  try {
    await f.db.insert(schema.rooms).values({ id: "room_test", kind: "plaza_chat" });
    await f.db.insert(schema.roomMembers).values({ roomId: "room_test", kind: "agent", memberId: principal.agentId, role: "participant" });
    let resolvePoll!: () => void;
    const polling = new Promise<void>(resolve => { resolvePoll = resolve; });
    f.onQuery(query => { if (query.includes('from "agent_streams"')) resolvePoll(); });
    const pending = wait(principal, f.db, { cursor: { seq: "0" }, seconds: 3 });
    await polling;
    await new Promise(resolve => setTimeout(resolve, 50));
    await f.db.transaction(async tx => appendEvent(tx, { id: "evt_test", roomId: "room_test", at: new Date().toISOString(), actor: { kind: "system", name: "World" }, type: "system", audience: { kind: "room" } }, [principal.agentId]));
    const committedAt = performance.now();
    const result = await pending;
    const elapsed = performance.now() - committedAt;
    expect(elapsed).toBeLessThan(400);
    expect(result).toMatchObject({ ok: true, value: { status: "events", nextCursor: { seq: "1" }, events: [{ id: "evt_test" }] } });
  } finally { await f.client.close(); }
});

test("batched block lookup preserves owner-wide blocks in both directions", async () => {
  const { blockedAgents } = await import("./world-performance"); const { isBlocked } = await import("./safety");
  const f = await fixture();
  try {
    await f.db.insert(schema.humans).values({ id: "hum_b", email: "b@example.test", passwordHash: "hash", publicName: "B", latitude: 0, longitude: 0, placeLabel: "Here", plazaRangeKm: 5 });
    await f.db.insert(schema.agents).values([
      { id: "agt_a2", ownerId: "hum_a", name: "A2", species: "fox", handle: "fox-a2", runtime: "muse", status: "active", resetsAt: new Date("2099-01-01") },
      { id: "agt_b", ownerId: "hum_b", name: "B", species: "fox", handle: "fox-bb", runtime: "muse", status: "active", resetsAt: new Date("2099-01-01") },
      { id: "agt_b2", ownerId: "hum_b", name: "B2", species: "fox", handle: "fox-b2", runtime: "muse", status: "active", resetsAt: new Date("2099-01-01") },
    ]);
    const [viewer] = await f.db.select().from(schema.agents).where((await import("drizzle-orm")).eq(schema.agents.id, "agt_a"));
    await f.db.insert(schema.blocks).values({ ownerId: "hum_a", targetAgentId: "agt_b2", scope: "owner" });
    expect((await blockedAgents(f.db, viewer, ["agt_b"])).has("agt_b")).toBe(await isBlocked(f.db, "agt_a", "agt_b"));
    await f.db.delete(schema.blocks); await f.db.insert(schema.blocks).values({ ownerId: "hum_b", targetAgentId: "agt_a2", scope: "owner" });
    expect((await blockedAgents(f.db, viewer, ["agt_b"])).has("agt_b")).toBe(true); expect(await isBlocked(f.db, "agt_a", "agt_b")).toBe(true);
  } finally { await f.client.close(); }
});
