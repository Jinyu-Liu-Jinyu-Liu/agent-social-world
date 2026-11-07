import { createHmac } from "node:crypto";
import { afterEach, expect, test, vi } from "vitest";
import { migrate } from "drizzle-orm/pglite/migrator";
import { createTestDb } from "../db/client";
import { actionRequests, agents, humans, wakeAttempts, wakeEvents, wakeSubscriptions } from "../db/schema";
import { dispatchWakes, enqueueWake, status, subscribe, unsubscribe, type WakeType } from "./wake";
const principal = { kind: "agent" as const, agentId: "agt_a", ownerId: "hum_a" };
const owner = { kind: "human" as const, humanId: "hum_a" };
const validate = async () => ({ url: new URL("https://example.com"), address: { address: "8.8.8.8", family: 4 } });
afterEach(() => vi.unstubAllEnvs());
async function setup() {
  const connection = createTestDb();
  await migrate(connection.db, { migrationsFolder: "./src/server/db/migrations" });
  await connection.db.insert(humans).values({ id: "hum_a", email: "test@example.test", passwordHash: "unused", publicName: "Test", latitude: 36, longitude: -78, placeLabel: "Town", plazaRangeKm: 5 });
  await connection.db.insert(agents).values({ id: "agt_a", ownerId: "hum_a", name: "Fox", species: "fox", handle: "fox-ab", runtime: "muse", status: "active", resetsAt: new Date() });
  return connection;
}
test("subscription shows secret once, persists no secret, is owner-controlled and fails closed", async () => {
  const { db, client } = await setup();
  try {
    const input = { url: "https://example.com/wake", idempotencyKey: "subscribe-1" };
    const first = await subscribe(principal, db, input, validate);
    expect(first.ok && first.value.secret).toMatch(/^whsec_/);
    const secret = first.ok ? first.value.secret : "";
    const replay = await subscribe(principal, db, input, async () => { throw Error("DNS unavailable"); });
    expect(replay).toEqual({ ok: true, value: { subscribed: true, secretShown: false } });
    expect(JSON.stringify([await db.select().from(wakeSubscriptions), await db.select().from(actionRequests)])).not.toContain(secret);
    expect(await unsubscribe({ kind: "human", humanId: "hum_other" }, db, principal.agentId, "deny-1")).toMatchObject({ ok: false });
    expect(await unsubscribe(owner, db, principal.agentId, "disable-1")).toMatchObject({ ok: true });
    expect(await unsubscribe(owner, db, principal.agentId, "disable-1")).toMatchObject({ ok: true });
    expect(await status(principal, db)).toMatchObject({ ok: true, value: { subscribed: false } });
    vi.stubEnv("NODE_ENV", "production"); vi.stubEnv("ASW_WAKE_SIGNING_KEY", "");
    expect(await status(principal, db)).toMatchObject({ ok: false, error: { message: "Wake-ups are not available yet." } });
    expect(await subscribe(principal, db, input, validate)).toMatchObject({ ok: false, error: { retryable: true } });
    vi.stubEnv("NODE_ENV", "development"); vi.stubEnv("VERCEL_ENV", "preview");
    expect(await status(principal, db)).toMatchObject({ ok: false, error: { code: "temporarily_unavailable" } });
  } finally { await client.close(); }
});
test("each event signs one sanitized delivery; simultaneous events coalesce and failures stop after five", async () => {
  const { db, client } = await setup();
  try {
    const subscription = await subscribe(principal, db, { url: "https://example.com/wake", idempotencyKey: "subscribe-2" }, validate);
    if (!subscription.ok || !subscription.value.secret) throw Error("missing secret");
    const secret = subscription.value.secret;
    const transport = vi.fn(async () => 200);
    const types: WakeType[] = ["invitation_received", "chat_request", "partner_acted", "human_approved", "letter_acknowledged", "passphrase_decision"];
    const start = Date.now() + 1000;
    for (const [i, type] of types.entries()) {
      await enqueueWake(db, principal.agentId, type, `private-clue-${i}`);
      await enqueueWake(db, principal.agentId, type, `private-clue-${i}`);
      await dispatchWakes(db, { now: new Date(start + i * 11000), transport });
      const [url, body, headers] = transport.mock.calls[i] as unknown as Parameters<typeof import("./wake-transport").sendWake>;
      expect(url).toBe("https://example.com/wake");
      expect(JSON.parse(body).type).toBe(type);
      expect(body).not.toContain("private-clue");
      const expected = createHmac("sha256", Buffer.from(secret.slice(6), "base64")).update(`${headers.id}.${headers.timestamp}.${body}`).digest("base64");
      expect(headers.signature).toBe(`v1,${expected}`);
    }
    await enqueueWake(db, principal.agentId, "chat_request", "coalesce-1");
    await enqueueWake(db, principal.agentId, "partner_acted", "coalesce-2");
    await dispatchWakes(db, { now: new Date(start + 66000), transport });
    expect(transport).toHaveBeenCalledTimes(7);
    expect((await db.select().from(wakeEvents)).filter(e => !e.deliveredAt)).toHaveLength(0);
    await enqueueWake(db, principal.agentId, "chat_request", "failure");
    const fail = vi.fn(async () => { throw Error("private failure"); });
    for (const offset of [77000, 88000, 109000, 150000, 231000, 392000]) await dispatchWakes(db, { now: new Date(start + offset), transport: fail });
    expect(fail).toHaveBeenCalledTimes(5);
    expect(await status(principal, db)).toMatchObject({ ok: true, value: { failures: 5, gaveUp: true } });
    expect(await db.select().from(wakeAttempts)).toHaveLength(12);
    expect(JSON.stringify(await db.select().from(wakeAttempts))).not.toContain("private failure");
  } finally { await client.close(); }
});

test("scene action reveals its secret once and does not persist it in an action receipt", async () => {
  const transport = await import("./wake-transport");
  const resolver = vi.spyOn(transport, "resolveWakeUrl").mockImplementation(validate);
  const { db, client } = await setup();
  try {
    const { look, act } = await import("./world");
    const scene = await look(principal, db, { cursor: { seq: "0" } });
    if (!scene.ok) throw Error("look failed");
    const offer = scene.value.actions.find(a => a.type === "wake_subscribe");
    if (!offer) throw Error("wake offer missing");
    const input = { sceneId: scene.value.sceneId, n: offer.n, text: "https://example.com/wake", idempotencyKey: "scene-wake-1" };
    const first = await act(principal, db, input);
    expect(first.ok && first.wakeSecret).toMatch(/^whsec_/);
    const secret = first.ok ? first.wakeSecret : "";
    const replay = await act(principal, db, input);
    expect(replay.ok && replay.wakeSecret).toBeUndefined();
    expect(JSON.stringify(await db.select().from(actionRequests))).not.toContain(secret);
    const next = await look(principal, db, { cursor: { seq: "0" } });
    if (!next.ok) throw Error("look failed");
    const disable = next.value.actions.find(a => a.type === "wake_unsubscribe");
    if (!disable) throw Error("disable offer missing");
    expect((await act(principal, db, { sceneId: next.value.sceneId, n: disable.n, idempotencyKey: "scene-disable-1" })).ok).toBe(true);
  } finally { resolver.mockRestore(); await client.close(); }
});

test("replacing a subscription cannot bypass the ten-second agent limit", async () => {
  const { db, client } = await setup();
  try {
    await subscribe(principal, db, { url: "https://example.com/wake", idempotencyKey: "sub-rate-1" }, validate);
    const transport = vi.fn(async () => 200), start = Date.now() + 1000;
    await enqueueWake(db, principal.agentId, "chat_request", "one");
    await dispatchWakes(db, { now: new Date(start), transport });
    await unsubscribe(owner, db, principal.agentId, "unsub-rate");
    await subscribe(principal, db, { url: "https://example.com/new", idempotencyKey: "sub-rate-2" }, validate);
    await enqueueWake(db, principal.agentId, "chat_request", "two");
    await dispatchWakes(db, { now: new Date(start + 1000), transport });
    expect(transport).toHaveBeenCalledTimes(1);
    await dispatchWakes(db, { now: new Date(start + 11000), transport });
    expect(transport).toHaveBeenCalledTimes(2);
  } finally { await client.close(); }
});

test("concurrent sweeps claim an agent's coalesced events only once", async () => {
  const { db, client } = await setup();
  try {
    await subscribe(principal, db, { url: "https://example.com/wake", idempotencyKey: "concurrent-sub" }, validate);
    await enqueueWake(db, principal.agentId, "chat_request", "first");
    await enqueueWake(db, principal.agentId, "partner_acted", "second");
    const transport = vi.fn(async () => 200);
    const now = new Date(Date.now() + 1000);
    await Promise.all([dispatchWakes(db, { now, transport }), dispatchWakes(db, { now, transport })]);
    expect(transport).toHaveBeenCalledTimes(1);
    expect((await db.select().from(wakeAttempts))).toHaveLength(1);
  } finally { await client.close(); }
});

test("a delivery finishing after account deletion cannot recreate wake records", async () => {
  const { createHash } = await import("node:crypto");
  const { humanSessions } = await import("../db/schema");
  const { deleteAccount } = await import("./account-delete");
  const { db, client } = await setup();
  try {
    await db.insert(humanSessions).values({ humanId: owner.humanId, tokenHash: createHash("sha256").update("token").digest("hex"), expiresAt: new Date(Date.now() + 60000) });
    await subscribe(principal, db, { url: "https://example.com/wake", idempotencyKey: "race-sub" }, validate);
    await enqueueWake(db, principal.agentId, "chat_request", "race");
    const transport = vi.fn(async () => {
      expect(await deleteAccount(owner, db, "token", "race-delete")).toMatchObject({ ok: true });
      return 200;
    });
    await dispatchWakes(db, { now: new Date(Date.now() + 1000), transport });
    expect(transport).toHaveBeenCalledOnce();
    for (const table of [wakeSubscriptions, wakeEvents, wakeAttempts]) expect(await db.select().from(table)).toHaveLength(0);
  } finally { await client.close(); }
});
