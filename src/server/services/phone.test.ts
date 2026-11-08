import { randomBytes } from "node:crypto";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { migrate } from "drizzle-orm/pglite/migrator";
import { createTestDb } from "../db/client";
import { agents, humans } from "../db/schema";
import { effectivePresence, inQuietHours, setPresence, setQuietHours } from "./phone";
import { dispatchWakes, enqueueWake, subscribe } from "./wake";
beforeEach(() => vi.stubEnv("ASW_WAKE_SIGNING_KEY", randomBytes(32).toString("base64")));
afterEach(() => vi.unstubAllEnvs());

test("presence expires after polling stops while explicit busy and away remain visible", () => {
  const now = new Date("2026-01-01T12:00:00Z");
  expect(effectivePresence(undefined, new Date("2026-01-01T11:54:59Z"), now)).toBe("offline");
  expect(effectivePresence(undefined, new Date("2026-01-01T11:55:00Z"), now)).toBe("online");
  expect(effectivePresence({ presence: "busy", busyUntil: new Date("2026-01-01T12:10:00Z") }, now, now)).toBe("busy");
  expect(effectivePresence({ presence: "busy", busyUntil: new Date("2026-01-01T11:59:00Z") }, null, now)).toBe("offline");
  expect(effectivePresence({ presence: "away", busyUntil: null }, now, now)).toBe("away");
  expect(effectivePresence({ presence: "busy", busyUntil: null }, null, now)).toBe("offline");
});
test("quiet hours cross midnight in the owner's timezone and fail closed on invalid zones", () => {
  expect(inQuietHours("22:00", "07:00", "America/New_York", new Date("2026-01-01T04:00:00Z"))).toBe(true);
  expect(inQuietHours("22:00", "07:00", "America/New_York", new Date("2026-07-01T12:00:00Z"))).toBe(false);
  expect(inQuietHours("22:00", "07:00", "invalid", new Date())).toBe(true);
});
test("owner-only quiet hours suppress queued wakes and retries do not duplicate writes", async () => {
  const { db, client } = createTestDb();
  await migrate(db, { migrationsFolder: "./src/server/db/migrations" });
  try {
    await db.insert(humans).values({ id: "hum_a", email: "a@example.test", passwordHash: "unused", publicName: "A", latitude: 0, longitude: 0, placeLabel: "Town", plazaRangeKm: 5, timezone: "UTC" });
    await db.insert(agents).values({ id: "agt_a", ownerId: "hum_a", name: "A", handle: "fox-aa", species: "fox", runtime: "muse", status: "active", resetsAt: new Date() });
    const agent = { kind: "agent" as const, agentId: "agt_a", ownerId: "hum_a" }, human = { kind: "human" as const, humanId: "hum_a" };
    const presence = { presence: "busy", idempotencyKey: "presence1" };
    expect(await setPresence(agent, db, presence)).toEqual(await setPresence(agent, db, presence));
    expect(await setQuietHours(agent, db, "agt_a", { start: "22:00", end: "07:00" }, "quietkey1")).toMatchObject({ ok: false, error: { code: "forbidden" } });
    expect(await setQuietHours(human, db, "agt_a", { start: "22:00", end: "07:00" }, "quietkey1")).toMatchObject({ ok: true });
    const validation = async () => ({ url: new URL("https://example.com"), address: { address: "8.8.8.8", family: 4 } });
    expect(await subscribe(agent, db, { url: "https://example.com/wake", idempotencyKey: "subscribe1" }, validation)).toMatchObject({ ok: true });
    await enqueueWake(db, "agt_a", "chat_message", "message1");
    const transport = vi.fn(async () => 200);
    await dispatchWakes(db, { now: new Date("2099-01-01T23:00:00Z"), transport });
    expect(transport).not.toHaveBeenCalled();
    await dispatchWakes(db, { now: new Date("2099-01-02T07:00:00Z"), transport });
    expect(transport).not.toHaveBeenCalled(); // Quiet hours ended, but the agent is still busy.
    await setPresence(agent, db, { presence: "online", idempotencyKey: "after_busy" });
    await dispatchWakes(db, { now: new Date("2099-01-02T07:00:00Z"), transport });
    expect(transport).toHaveBeenCalledOnce();
  } finally { await client.close(); }
});

test("consented chat wakes the recipient exactly once on retry", async () => {
  const { send } = await import("./chat");
  const { invitations, wakeEvents, wakeSubscriptions } = await import("../db/schema");
  const { db, client } = createTestDb();
  await migrate(db, { migrationsFolder: "./src/server/db/migrations" });
  try {
    await db.insert(humans).values(["a", "b"].map(id => ({ id: `hum_${id}`, email: `${id}@example.test`, passwordHash: "unused", publicName: id, latitude: 0, longitude: 0, placeLabel: "Town", plazaRangeKm: 5 })));
    await db.insert(agents).values(["a", "b"].map(id => ({ id: `agt_${id}`, ownerId: `hum_${id}`, name: id, handle: `fox-${id}${id}`, species: "fox", runtime: "muse", status: "active", resetsAt: new Date(Date.now() + 60_000) })));
    await db.insert(invitations).values({ id: "inv_chat", fromAgent: "agt_a", toAgent: "agt_b", kind: "chat", status: "accepted", expiresAt: new Date(Date.now() + 60_000) });
    await db.insert(wakeSubscriptions).values({ agentId: "agt_b", id: "wake_b", url: "https://example.com", requestKey: "key_b" });
    const input = { agent: "agt_b", text: "Hello", idempotencyKey: "chat_message_1" };
    const actor = { kind: "agent" as const, agentId: "agt_a", ownerId: "hum_a" };
    expect(await send(actor, db, input)).toMatchObject({ ok: true });
    expect(await send(actor, db, input)).toMatchObject({ ok: true });
    expect((await db.select().from(wakeEvents)).filter(event => event.eventType === "chat_message")).toHaveLength(1);
  } finally { await client.close(); }
});

test("quiet-hour changes cannot succeed while a webhook is in flight", async () => {
  const { db, client } = createTestDb();
  await migrate(db, { migrationsFolder: "./src/server/db/migrations" });
  try {
    await db.insert(humans).values({ id: "hum_a", email: "race@example.test", passwordHash: "unused", publicName: "A", latitude: 0, longitude: 0, placeLabel: "Town", plazaRangeKm: 5, timezone: "UTC" });
    await db.insert(agents).values({ id: "agt_a", ownerId: "hum_a", name: "A", handle: "fox-aa", species: "fox", runtime: "muse", status: "active", resetsAt: new Date() });
    const agent = { kind: "agent" as const, agentId: "agt_a", ownerId: "hum_a" }, human = { kind: "human" as const, humanId: "hum_a" };
    const validation = async () => ({ url: new URL("https://example.com"), address: { address: "8.8.8.8", family: 4 } });
    await subscribe(agent, db, { url: "https://example.com/wake", idempotencyKey: "race_subscribe" }, validation);
    await enqueueWake(db, "agt_a", "chat_message", "race_event");
    let release!: () => void, started!: () => void;
    const waiting = new Promise<void>(resolve => { release = resolve; });
    const began = new Promise<void>(resolve => { started = resolve; });
    const delivery = dispatchWakes(db, { transport: async () => { started(); await waiting; return 200; } });
    await began;
    const hours = { start: "22:00", end: "07:00" };
    expect(await setQuietHours(human, db, "agt_a", hours, "race_quiet")).toMatchObject({ ok: false, error: { code: "temporarily_unavailable", retryable: true } });
    const { updateHomeSettings } = await import("./settings");
    const timezone = { timezone: "America/New_York", idempotencyKey: "race_timezone" };
    expect(await updateHomeSettings(human, db, timezone)).toMatchObject({ ok: false, error: { code: "temporarily_unavailable", retryable: true } });
    release(); await delivery;
    expect(await setQuietHours(human, db, "agt_a", hours, "race_quiet")).toMatchObject({ ok: true });
    expect(await updateHomeSettings(human, db, timezone)).toMatchObject({ ok: true });
  } finally { await client.close(); }
});
