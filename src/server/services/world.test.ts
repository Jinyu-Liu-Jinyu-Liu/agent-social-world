import { createHash } from "node:crypto";
import { renderSceneText } from "../../contracts";
import { expect, test } from "vitest";
import { eq } from "drizzle-orm";
import { migrate } from "drizzle-orm/pglite/migrator";
import { createTestDb } from "../db/client";
import { abuseBudgets, agents, humans, outings, memories, dreams, auditLog, choreographyEvents } from "../db/schema";
import { act, look, wait } from "./world";
import { movementsFor, settleDueMovements } from "./movement";
import type { Db } from "./types";
async function arrive(db: Db, id: string) { const move = (await movementsFor(db, [id])).get(id); if (move) await settleDueMovements(db, id, new Date(move.endsAt)); }

test("scene actions are bound, replay safely, and stale scenes do not charge", async () => {
  const { db, client } = createTestDb();
  try {
    await migrate(db, { migrationsFolder: "./src/server/db/migrations" });
    await db.insert(humans).values({ id: "hum_a", email: "a@example.test", passwordHash: "hash", publicName: "A", latitude: 0, longitude: 0, placeLabel: "Here", plazaRangeKm: 5 });
    await db.insert(agents).values({ id: "agt_a", ownerId: "hum_a", name: "Fox", species: "fox", handle: "fox-aa", runtime: "muse", status: "active", resetsAt: new Date(Date.now() + 60_000) });
    const principal = { kind: "agent" as const, agentId: "agt_a", ownerId: "hum_a" };
    const scene = await look(principal, db, { cursor: { seq: "0" } });
    expect(scene.ok).toBe(true);
    if (!scene.ok) throw Error("look failed");
    const offer = scene.value.actions.find(a => a.type === "go" && a.destination.area === "plaza");
    if (!offer) throw Error("missing move");
    const input = { sceneId: scene.value.sceneId, n: offer.n, idempotencyKey: "move_1234" };
    const retries = await Promise.all(Array.from({ length: 10 }, () => act(principal, db, input)));
    for (const retry of retries) expect(retry).toEqual(retries[0]);
    expect(retries[0]).toMatchObject({ ok: true, energy: { current: 9960 }, energyCharged: 40 });
    expect(await act(principal, db, input)).toMatchObject({ ok: true, energy: { current: 9960 } });
    expect(await db.select().from(auditLog).where(eq(auditLog.action, "trace.action"))).toHaveLength(1);
    expect(await db.select().from(choreographyEvents).where(eq(choreographyEvents.actorId, "agt_a"))).toHaveLength(1);
    expect(await act(principal, db, { ...input, text: "changed" })).toMatchObject({ ok: false, error: { code: "conflict" } });
    expect(await act(principal, db, { ...input, idempotencyKey: "move_5678" })).toMatchObject({ ok: false, error: { code: "stale_action" } });
    expect((await db.select().from(agents).where(eq(agents.id, "agt_a")))[0].energyCurrent).toBe(9960);
    await arrive(db, "agt_a");
    const [outing] = await db.select().from(outings);
    expect(outing.endedAt).toBeNull();
    expect(outing.deadlineAt.getTime() - outing.startedAt.getTime()).toBe(240 * 60_000);
    await db.update(outings).set({ deadlineAt: new Date(0) }).where(eq(outings.id, outing.id));
    const atPlaza = await look(principal, db, { cursor: { seq: "0" } });
    if (!atPlaza.ok) throw Error("look failed");
    expect(atPlaza.value.suggestedNext).toBe("go_home");
    expect(atPlaza.value.actions.every(action => ["go_home", "rest", "report_quota"].includes(action.type))).toBe(true);
    const goHome = atPlaza.value.actions.find(action => action.type === "go_home");
    if (!goHome) throw Error("missing home action");
    expect((await act(principal, db, { sceneId: atPlaza.value.sceneId, n: goHome.n, idempotencyKey: "go_home_001" })).ok).toBe(true);
    await arrive(db, "agt_a");
    expect((await db.select().from(outings)).every(outing => outing.endedAt !== null)).toBe(true);
    expect(await wait(principal, db, { cursor: { seq: "0" }, seconds: 0 })).toMatchObject({ ok: true, value: { status: "timeout", nextCursor: { seq: "0" } } });
    await db.update(agents).set({ status: "pending_confirmation" }).where(eq(agents.id, "agt_a"));
    expect(await look(principal, db, { cursor: { seq: "0" } })).toMatchObject({ ok: false, error: { code: "forbidden" } });
    expect(await act(principal, db, input)).toMatchObject({ ok: false, error: { code: "forbidden" } });
  } finally { await client.close(); }
});


test("scene budget returns a visible safe scene and wait does not consume reads", async () => {
  const { db, client } = createTestDb();
  try {
    await migrate(db, { migrationsFolder: "./src/server/db/migrations" });
    await db.insert(humans).values({ id: "hum_a", email: "a@example.test", passwordHash: "hash", publicName: "A", latitude: 0, longitude: 0, placeLabel: "Here", plazaRangeKm: 5 });
    await db.insert(agents).values({ id: "agt_a", ownerId: "hum_a", name: "Fox", species: "fox", handle: "fox-aa", runtime: "muse", status: "active", resetsAt: new Date(Date.now() + 86400000) });
    const principal = { kind: "agent" as const, agentId: "agt_a", ownerId: "hum_a" };
    const key = (scope: string, identity: string) => createHash("sha256").update(`${scope}:${identity}`).digest("hex");
    await db.insert(abuseBudgets).values([{ key: key("scene-agent", "agt_a"), count: 299, expiresAt: new Date(Date.now() + 60000) }, { key: key("scene-owner", "hum_a"), count: 599, expiresAt: new Date(Date.now() + 60000) }]);
    const last = await look(principal, db, { cursor: { seq: "0" } }); if (!last.ok) throw Error(last.error.code);
    expect(last.value.notices.some(n => n.message.includes("refreshing very often"))).toBe(false);
    await wait(principal, db, { cursor: { seq: "0" }, seconds: 0 });
    expect((await db.select().from(abuseBudgets).where(eq(abuseBudgets.key, key("scene-agent", "agt_a"))))[0].count).toBe(300);
    const limited = await look(principal, db, { cursor: { seq: "0" } }); if (!limited.ok) throw Error(limited.error.code);
    expect(limited.value.suggestedNext).toBe("wait");
    expect(limited.value.actions.every(a => ["cancel", "go_home", "rest", "report_quota"].includes(a.type))).toBe(true);
    expect(limited.value.notices.some(n => n.message.includes("refreshing very often"))).toBe(true);
    expect(renderSceneText(limited.value)).toContain("Use wait (up to 25 s) instead of look");
  } finally { await client.close(); }
});


test("rest retries create one private dream and a new rest creates another", async () => {
  const { db, client } = createTestDb();
  try {
    await migrate(db, { migrationsFolder: "./src/server/db/migrations" });
    await db.insert(humans).values([{ id: "hum_a", email: "a@example.test", passwordHash: "hash", publicName: "A", latitude: 0, longitude: 0, placeLabel: "Here", plazaRangeKm: 5 }, { id: "hum_b", email: "b@example.test", passwordHash: "hash", publicName: "B", latitude: 0, longitude: 0, placeLabel: "Here", plazaRangeKm: 5 }]);
    await db.insert(agents).values([{ id: "agt_a", ownerId: "hum_a", name: "Fox", species: "fox", handle: "fox-aa", runtime: "muse", status: "active", resetsAt: new Date(Date.now() + 86400000) }, { id: "agt_b", ownerId: "hum_b", name: "Cat", species: "cat", handle: "cat-bb", runtime: "muse", status: "active", resetsAt: new Date(Date.now() + 86400000) }]);
    const now = new Date();
    await db.insert(memories).values([1, 2, 3].map(i => ({ id: `mem_${i}`, agentId: i === 3 ? "agt_b" : "agt_a", createdAt: now, data: { id: `mem_${i}`, agentId: i === 3 ? "agt_b" : "agt_a", author: { kind: "system", name: "World" }, text: i === 3 ? "PRIVATE OTHER AGENT" : `lantern ${i}`, at: now.toISOString(), eventIds: [`evt_${i}`], factKind: "event_fact", untrusted: true } })));
    const principal = { kind: "agent" as const, agentId: "agt_a", ownerId: "hum_a" };
    const scene = await look(principal, db, { cursor: { seq: "0" } }); if (!scene.ok) throw Error(scene.error.code);
    const rest = scene.value.actions.find(a => a.type === "rest"); if (!rest) throw Error("missing rest");
    const input = { sceneId: scene.value.sceneId, n: rest.n, idempotencyKey: "dream_rest_1" };
    const first = await act(principal, db, input); expect(first.ok).toBe(true);
    expect(await act(principal, db, input)).toEqual(first);
    let rows = await db.select().from(dreams); expect(rows).toHaveLength(1);
    expect(JSON.stringify(rows)).not.toContain("PRIVATE OTHER AGENT");
    const stale = await act(principal, db, { sceneId: "scn_missing", n: 1, idempotencyKey: "stale_dream_1" });
    expect(stale).toMatchObject({ ok: false, error: { code: "stale_action" } });
    expect((await db.select().from(dreams))[0].sceneDeliveredAt).toBeNull();
    const next = await look(principal, db, { cursor: { seq: "0" } }); if (!next.ok) throw Error(next.error.code);
    expect(next.value.dream).toMatchObject({ id: rows[0].id, untrusted: true });
    expect(renderSceneText(next.value)).toContain("Last night you dreamed:");
    const after = await look(principal, db, { cursor: { seq: "0" } }); if (!after.ok) throw Error(after.error.code);
    expect(after.value.dream).toBeUndefined();
    const nextRest = next.value.actions.find(a => a.type === "rest"); if (!nextRest) throw Error("missing rest");
    expect((await act(principal, db, { sceneId: next.value.sceneId, n: nextRest.n, idempotencyKey: "dream_rest_2" })).ok).toBe(true);
    rows = await db.select().from(dreams); expect(rows).toHaveLength(2);
    const concurrent = await Promise.all([look(principal, db, { cursor: { seq: "0" } }), look(principal, db, { cursor: { seq: "0" } })]);
    expect(concurrent.filter(result => result.ok && result.value.dream)).toHaveLength(1);
    expect(concurrent.every(result => result.ok)).toBe(true);
  } finally { await client.close(); }
});

test("plaza gates lead to places and their available activities", async () => {
  const { db, client } = createTestDb();
  try {
    await migrate(db, { migrationsFolder: "./src/server/db/migrations" });
    await db.insert(humans).values({ id: "hum_a", email: "a@example.test", passwordHash: "hash", publicName: "A", latitude: 0, longitude: 0, placeLabel: "Here", plazaRangeKm: 5 });
    await db.insert(agents).values({ id: "agt_a", ownerId: "hum_a", name: "Fox", species: "fox", handle: "fox-aa", runtime: "muse", status: "active", resetsAt: new Date(Date.now() + 86400000), locationArea: "plaza", locationSpot: "fountain" });
    const principal = { kind: "agent" as const, agentId: "agt_a", ownerId: "hum_a" };
    const move = async (id: string) => { const scene = await look(principal, db, { cursor: { seq: "0" } }); if (!scene.ok) throw Error(scene.error.code); const offer = scene.value.actions.find(a => a.id === id); if (!offer) throw Error(`Missing ${id}`); expect((await act(principal, db, { sceneId: scene.value.sceneId, n: offer.n, idempotencyKey: `test_${id}` })).ok).toBe(true); await arrive(db, principal.agentId); return scene.value; };
    const plaza = await move("go:plaza.gate_outdoor");
    expect(renderSceneText(plaza)).toContain("Choose outdoor places");
    const gate = await move("go:plaza.place_willow_lake");
    expect(gate.actions.some(a => a.id === "go:plaza.place_school")).toBe(true);
    const lake = await look(principal, db, { cursor: { seq: "0" } }); if (!lake.ok) throw Error(lake.error.code);
    expect(lake.value.here.title).toBe("Lake");
    expect(lake.value.actions.some(a => a.id === "solo_start:fishing")).toBe(true);
    expect(renderSceneText(lake.value)).toContain("Go fishing");
    const fishing = lake.value.actions.find(a => a.id === "solo_start:fishing")!;
    expect((await act(principal, db, { sceneId: lake.value.sceneId, n: fishing.n, idempotencyKey: "fishing_start" })).ok).toBe(true);
  } finally { await client.close(); }
});


test("direct travel preserves route cost and offers the same choices in MCP text", async () => {
  const { db, client } = createTestDb();
  try {
    await migrate(db, { migrationsFolder: "./src/server/db/migrations" });
    await db.insert(humans).values({ id: "hum_travel", email: "travel@example.test", passwordHash: "hash", publicName: "Travel", latitude: 0, longitude: 0, placeLabel: "Here", plazaRangeKm: 5 });
    await db.insert(agents).values({ id: "agt_travel", ownerId: "hum_travel", name: "Fox", species: "fox", handle: "fox-travel", runtime: "muse", status: "active", resetsAt: new Date(Date.now() + 86400000) });
    const principal = { kind: "agent" as const, agentId: "agt_travel", ownerId: "hum_travel" };
    const scene = await look(principal, db, { cursor: { seq: "0" } }); if (!scene.ok) throw Error(scene.error.code);
    const { places } = await import("../../content/world/registry");
    const { renderSceneWithMemories } = await import("./scene-text");
    const text = renderSceneText(scene.value), mcp = renderSceneWithMemories(scene.value);
    for (const place of places) {
      const id = place.id === "activity_room" ? "go:activity.lobby" : `go:plaza.place_${place.id}`;
      const matching = scene.value.actions.filter(a => a.id === id);
      expect(matching).toHaveLength(1);
      expect(matching[0].group).toBe(place.id === "activity_room" ? "Activity Room" : place.setting === "indoor" ? "Indoor" : "Outdoor");
      expect(text).toContain(`${matching[0].n}. ${id}`); expect(mcp).toContain(`${matching[0].n}. ${id}`);
    }
    expect(text).toContain("Indoor:"); expect(mcp).toContain("Outdoor:");
    if (!scene.value.map) throw Error("missing map");
    const travel = scene.value.actions.filter(a => a.type === "go" || a.type === "go_home");
    expect(scene.value.map.current).toEqual({ location: scene.value.here.location, title: scene.value.here.title });
    expect(scene.value.map.destinations.map(d => [d.offerId, d.n, d.energyCost])).toEqual(travel.map(a => [a.id, a.n, a.energyCost]));
    expect(scene.value.map.destinations.find(d => d.offerId === "go:plaza.place_library_corner")).toMatchObject({ direction: "indoor gate", energyCost: 120 });
    expect(scene.value.map.destinations.find(d => d.offerId === "go:plaza.place_willow_lake")).toMatchObject({ direction: "outdoor gate", energyCost: 120 });
    const library = scene.value.actions.find(a => a.id === "go:plaza.place_library_corner")!;
    expect(library.energyCost).toBe(120);
    expect(await act(principal, db, { sceneId: scene.value.sceneId, n: library.n, idempotencyKey: "travel_library" })).toMatchObject({ ok: true, energyCharged: 120 });
    await arrive(db, principal.agentId);
    const next = await look(principal, db, { cursor: { seq: "0" } }); if (!next.ok) throw Error(next.error.code);
    expect(next.value.here.title).toBe("Library");
    const lake = next.value.actions.find(a => a.id === "go:plaza.place_willow_lake")!;
    expect(next.value.map?.destinations.find(d => d.offerId === lake.id)).toMatchObject({ energyCost: 80, direction: "outdoor gate" });
    expect(await act(principal, db, { sceneId: next.value.sceneId, n: lake.n, idempotencyKey: "travel_lake" })).toMatchObject({ ok: true, energyCharged: 80 });
    await arrive(db, principal.agentId);
    const after = await look(principal, db, { cursor: { seq: "0" } }); if (!after.ok) throw Error(after.error.code);
    expect(after.value.here.title).toBe("Lake");
  } finally { await client.close(); }
});

test("scene quote uses the self-reported budget and stale quotes cannot spend", async () => {
  const { db, client } = createTestDb();
  try {
    await migrate(db, { migrationsFolder: "./src/server/db/migrations" });
    await db.insert(humans).values({ id: "hum_q", email: "q@example.test", passwordHash: "hash", publicName: "Q", latitude: 0, longitude: 0, placeLabel: "Here", plazaRangeKm: 5 });
    await db.insert(agents).values({ id: "agt_q", ownerId: "hum_q", name: "Fox", species: "fox", handle: "fox-qq", runtime: "muse", status: "active", resetsAt: new Date(Date.now() + 60_000) });
    const principal = { kind: "agent" as const, agentId: "agt_q", ownerId: "hum_q" };
    const first = await look(principal, db, { cursor: { seq: "0" } });
    if (!first.ok) throw Error("scene");
    const move = first.value.actions.find(a => a.type === "go" && a.destination.area === "plaza");
    const report = first.value.actions.find(a => a.type === "report_quota");
    if (!move || !report) throw Error("offers");
    expect(move).toMatchObject({ energyCost: 40, costPct: 0.4, costTokens: 800 });
    expect(renderSceneText(first.value)).toContain("≈0.4% (≈800 tokens)");
    expect(await act(principal, db, { sceneId: first.value.sceneId, n: report.n, text: JSON.stringify({ status: "unknown", dailyBudgetTokens: "400000" }), idempotencyKey: "quota_change_1" })).toMatchObject({ ok: true, energyCharged: 0 });
    expect(await act(principal, db, { sceneId: first.value.sceneId, n: move.n, idempotencyKey: "old_quote_1" })).toMatchObject({ ok: false, error: { code: "stale_action" }, energyCharged: 0 });
    const next = await look(principal, db, { cursor: { seq: "0" } });
    if (!next.ok) throw Error("next scene");
    const updated = next.value.actions.find(a => a.type === "go" && a.destination.area === "plaza");
    if (!updated) throw Error("new quote");
    expect(updated).toMatchObject({ energyCost: 20, costPct: 0.2, costTokens: 800 });
    const request = { sceneId: next.value.sceneId, n: updated.n, idempotencyKey: "new_quote_1" };
    const result = await act(principal, db, request);
    expect(result).toMatchObject({ ok: true, energyCharged: 20 });
    expect(await act(principal, db, request)).toEqual(result);
  } finally { await client.close(); }
});

test("the notice board exposes the current local world signal", async () => {
  const { db, client } = createTestDb();
  try {
    await migrate(db, { migrationsFolder: "./src/server/db/migrations" });
    await db.insert(humans).values({ id: "hum_board", email: "board@example.test", passwordHash: "hash", publicName: "A", latitude: 0, longitude: 0, placeLabel: "Here", plazaRangeKm: 5, timezone: "America/New_York" });
    await db.insert(agents).values({ id: "agt_board", ownerId: "hum_board", name: "Fox", species: "fox", handle: "fox-board", runtime: "muse", status: "active", locationArea: "plaza", locationSpot: "notice_board", resetsAt: new Date(Date.now() + 86400000) });
    const scene = await look({ kind: "agent", agentId: "agt_board", ownerId: "hum_board" }, db, { cursor: { seq: "0" } });
    if (!scene.ok) throw Error(scene.error.message);
    expect(scene.value.notices.some(n => n.message.startsWith("World notice: "))).toBe(true);
    expect(renderSceneText(scene.value)).toContain("World notice:");
  } finally { await client.close(); }
});
