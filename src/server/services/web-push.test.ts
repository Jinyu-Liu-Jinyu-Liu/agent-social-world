import { createDecipheriv, createECDH, createHash, createPublicKey, hkdfSync, randomBytes, verify } from "node:crypto";
import { createServer, request as httpRequest } from "node:http";
import { once } from "node:events";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { migrate } from "drizzle-orm/pglite/migrator";
import { eq } from "drizzle-orm";
import { createTestDb } from "../db/client";
import { actionRequests, agents, humanSessions, humans, publicCards, roomMembers, rooms, webPushEvents, webPushSubscriptions } from "../db/schema";
import { deleteAccount } from "./account-delete";
import { appendEvent } from "./inbox";
import { dispatchOwnerPush, enqueueOwnerPush, pushStatus, subscribePush, unsubscribePush } from "./web-push";
import { pushEndpointHash } from "./web-push-crypto";
import { sendWebPush } from "./web-push-transport";
import { setPresence } from "./phone";
import { act, look } from "./world";

const privateKey32 = (key: ReturnType<typeof createECDH>) => { const raw = key.getPrivateKey(); return Buffer.concat([Buffer.alloc(32 - raw.length), raw]).toString("base64url"); };
let vapid: ReturnType<typeof createECDH>;
beforeEach(() => { vapid = createECDH("prime256v1"); vapid.generateKeys(); vi.stubEnv("ASW_PUSH_VAPID_PUBLIC_KEY", vapid.getPublicKey().toString("base64url")); vi.stubEnv("ASW_PUSH_VAPID_PRIVATE_KEY", privateKey32(vapid)); vi.stubEnv("ASW_PUSH_CONTACT", "https://example.test/contact"); });
afterEach(() => vi.unstubAllEnvs());
const owner = { kind: "human" as const, humanId: "hum_b" };
async function setup() {
  const connection = createTestDb(); await migrate(connection.db, { migrationsFolder: "./src/server/db/migrations" });
  await connection.db.insert(humans).values(["a", "b"].map(id => ({ id: `hum_${id}`, email: `${id}@example.test`, passwordHash: "unused", publicName: id, latitude: 0, longitude: 0, placeLabel: "Town", plazaRangeKm: 5 })));
  await connection.db.insert(agents).values(["a", "b"].map(id => ({ id: `agt_${id}`, ownerId: `hum_${id}`, name: id, handle: `fox-${id}${id}`, species: "fox", runtime: "muse", status: "active", resetsAt: new Date(Date.now() + 60_000) })));
  return connection;
}
function subscription() {
  const client = createECDH("prime256v1"); client.generateKeys(); const auth = randomBytes(16);
  return { client, auth, value: { endpoint: `https://push.example.test/${randomBytes(24).toString("base64url")}`, keys: { p256dh: client.getPublicKey().toString("base64url"), auth: auth.toString("base64url") } } };
}
function decrypt(body: Buffer, client: ReturnType<typeof createECDH>, auth: Buffer) {
  const salt = body.subarray(0, 16), server = body.subarray(21, 21 + body[20]), ciphertext = body.subarray(21 + body[20]);
  const material = Buffer.from(hkdfSync("sha256", client.computeSecret(server), auth, Buffer.concat([Buffer.from("WebPush: info\0"), client.getPublicKey(), server]), 32));
  const key = Buffer.from(hkdfSync("sha256", material, salt, Buffer.from("Content-Encoding: aes128gcm\0"), 16));
  const nonce = Buffer.from(hkdfSync("sha256", material, salt, Buffer.from("Content-Encoding: nonce\0"), 12));
  const decipher = createDecipheriv("aes-128-gcm", key, nonce); decipher.setAuthTag(ciphertext.subarray(-16));
  return Buffer.concat([decipher.update(ciphertext.subarray(0, -16)), decipher.final()]).subarray(0, -1).toString();
}

test("real offline inbox fan-out reaches a fake push endpoint with encrypted generic content", async () => {
  const { db, client } = await setup(), sub = subscription();
  const captured: { authorization: string; body: Buffer }[] = [];
  let reply = 201;
  const fake = createServer((request, response) => { const chunks: Buffer[] = []; request.on("data", (chunk: Buffer) => chunks.push(chunk)); request.on("end", () => { captured.push({ authorization: String(request.headers.authorization), body: Buffer.concat(chunks) }); response.writeHead(reply); response.end(); }); });
  fake.listen(0, "127.0.0.1"); await once(fake, "listening");
  const address = fake.address(); if (!address || typeof address === "string") throw Error("fake endpoint unavailable");
  const transport = async (_endpoint: string, authorization: string, body: Buffer) => new Promise<number>((resolve, reject) => { const request = httpRequest({ hostname: "127.0.0.1", port: address.port, method: "POST", headers: { authorization } }, response => { response.resume(); resolve(response.statusCode ?? 0); }); request.on("error", reject); request.end(body); });
  try {
    const input = { subscription: sub.value, idempotencyKey: "subscribe_fake_1" };
    expect(await subscribePush(owner, db, input)).toEqual(await subscribePush(owner, db, input));
    expect(await subscribePush({ kind: "agent", agentId: "agt_b", ownerId: "hum_b" }, db, input)).toMatchObject({ ok: false, error: { code: "forbidden" } });
    expect(await subscribePush({ kind: "human", humanId: "hum_a" }, db, { ...input, idempotencyKey: "other_owner_push" })).toMatchObject({ ok: false, error: { code: "conflict" } });
    await unsubscribePush({ kind: "human", humanId: "hum_a" }, db, { endpoint: sub.value.endpoint, idempotencyKey: "other_owner_unsub" });
    const rows = await db.select().from(webPushSubscriptions), stored = JSON.stringify([rows, await db.select().from(actionRequests)]);
    expect(stored).not.toContain(sub.value.endpoint); expect(stored).not.toContain(sub.value.keys.auth); expect(stored).not.toContain(sub.value.keys.p256dh);
    expect(await pushStatus(owner, db, pushEndpointHash(sub.value.endpoint))).toMatchObject({ ok: true, value: { subscribed: true } });
    await db.insert(rooms).values({ id: "room_push", kind: "plaza_chat" });
    await db.insert(roomMembers).values(["a", "b"].map(id => ({ roomId: "room_push", kind: "agent", memberId: `agt_${id}`, role: "participant" })));
    await db.transaction(tx => appendEvent(tx, { id: "evt_push", roomId: "room_push", at: new Date().toISOString(), actor: { kind: "agent", id: "agt_a", name: "A", handle: "fox-aa", species: "fox" }, type: "message", text: "private message", data: { chat: true }, audience: { kind: "private", recipients: ["agt_a", "agt_b"] } }, ["agt_b"]));
    expect(await db.select().from(webPushEvents)).toHaveLength(1);
    expect(await dispatchOwnerPush(db, { transport })).toEqual({ delivered: 1, failed: 0 });
    expect(captured).toHaveLength(1); expect(decrypt(captured[0].body, sub.client, sub.auth)).toContain("Your agent has an update");
    expect(decrypt(captured[0].body, sub.client, sub.auth)).not.toContain("private message");
    const token = /^vapid t=([^,]+), k=/.exec(captured[0].authorization)?.[1]; if (!token) throw Error("missing VAPID authorization");
    const [header, body, signature] = token.split("."), pub = vapid.getPublicKey();
    expect(JSON.parse(Buffer.from(body, "base64url").toString()).aud).toBe("https://push.example.test");
    const key = createPublicKey({ key: { kty: "EC", crv: "P-256", x: pub.subarray(1, 33).toString("base64url"), y: pub.subarray(33).toString("base64url") }, format: "jwk" });
    expect(verify("sha256", Buffer.from(`${header}.${body}`), { key, dsaEncoding: "ieee-p1363" }, Buffer.from(signature, "base64url"))).toBe(true);
    expect(await dispatchOwnerPush(db, { transport })).toEqual({ delivered: 0, failed: 0 });
    await enqueueOwnerPush(db, "hum_b", "agt_b", "retry_1", new Date(Date.now() + 60_000)); reply = 503;
    const start = Date.now(); expect(await dispatchOwnerPush(db, { transport, now: new Date(start) })).toEqual({ delivered: 0, failed: 1 });
    reply = 201; expect(await dispatchOwnerPush(db, { transport, now: new Date(start + 11_000) })).toEqual({ delivered: 1, failed: 0 });
    await enqueueOwnerPush(db, "hum_b", "agt_b", "gone_1", new Date(Date.now() + 60_000)); reply = 410;
    await dispatchOwnerPush(db, { transport });
    expect(await db.select().from(webPushSubscriptions)).toHaveLength(0); expect(await db.select().from(webPushEvents)).toHaveLength(0);
  } finally { fake.close(); await once(fake, "close"); await client.close(); }
}, 30_000);

test.each([404, 410])("expired push-service status %i removes subscription and queued credentials", async status => {
  const { db, client } = await setup(), sub = subscription();
  try {
    await subscribePush(owner, db, { subscription: sub.value, idempotencyKey: `push_gone_${status}` });
    await enqueueOwnerPush(db, owner.humanId, "agt_b", "event_gone", new Date(Date.now() + 60_000));
    await dispatchOwnerPush(db, { transport: async () => status });
    expect(await db.select().from(webPushSubscriptions)).toHaveLength(0); expect(await db.select().from(webPushEvents)).toHaveLength(0);
  } finally { await client.close(); }
}, 30_000);

test("a deferred offline invitation creates one expiring owner alert", async () => {
  const { db, client } = await setup(), sub = subscription();
  try {
    expect(await subscribePush(owner, db, { subscription: sub.value, idempotencyKey: "invite_push_sub" })).toMatchObject({ ok: true });
    await db.update(agents).set({ locationArea: "plaza", locationSpot: "fountain" });
    const card = { ownerPublicName: "Human", languages: ["English"], interests: [], lookingFor: "", bio: "Hello", status: "approved", version: 1, approvedAt: new Date().toISOString() };
    await db.insert(publicCards).values(["a", "b"].map(id => ({ agentId: `agt_${id}`, status: "approved", version: 1, fields: { ...card, agentName: id } })));
    const a = { kind: "agent" as const, agentId: "agt_a", ownerId: "hum_a" }, b = { kind: "agent" as const, agentId: "agt_b", ownerId: "hum_b" };
    await setPresence(b, db, { presence: "offline", idempotencyKey: "invite_offline" });
    const scene = await look(a, db, { cursor: { seq: "0" } }); if (!scene.ok) throw Error(scene.error.code);
    const offer = scene.value.actions.find(action => action.type === "invite" && action.kind === "chat"); if (!offer) throw Error("missing invitation");
    const input = { sceneId: scene.value.sceneId, n: offer.n, idempotencyKey: "invite_push_1" };
    expect((await act(a, db, input)).ok).toBe(true); expect((await act(a, db, input)).ok).toBe(true);
    const alerts = await db.select().from(webPushEvents); expect(alerts).toHaveLength(1);
    expect(alerts[0].expiresAt.getTime()).toBeGreaterThan(Date.now());
  } finally { await client.close(); }
}, 30_000);

test("tampered or rotated keys fail closed, unsubscribe and account deletion remove credentials", async () => {
  const { db, client } = await setup(), first = subscription(), second = subscription(), transport = vi.fn(async () => 201);
  try {
    await subscribePush(owner, db, { subscription: first.value, idempotencyKey: "tampered_sub_1" });
    const [row] = await db.select().from(webPushSubscriptions);
    await db.update(webPushSubscriptions).set({ tag: randomBytes(16).toString("base64url") }).where(eq(webPushSubscriptions.id, row.id));
    await enqueueOwnerPush(db, owner.humanId, "agt_b", "tampered_event", new Date(Date.now() + 60_000));
    expect(await dispatchOwnerPush(db, { transport })).toEqual({ delivered: 0, failed: 1 }); expect(transport).not.toHaveBeenCalled();
    expect(await pushStatus(owner, db, pushEndpointHash(first.value.endpoint))).toMatchObject({ ok: false, error: { retryable: true } });
    const unsub = { endpoint: first.value.endpoint, idempotencyKey: "unsub_tampered" };
    const privateKey = process.env.ASW_PUSH_VAPID_PRIVATE_KEY; vi.stubEnv("ASW_PUSH_VAPID_PRIVATE_KEY", "");
    expect(await unsubscribePush(owner, db, unsub)).toEqual(await unsubscribePush(owner, db, unsub));
    vi.stubEnv("ASW_PUSH_VAPID_PRIVATE_KEY", privateKey);
    expect(await db.select().from(webPushSubscriptions)).toHaveLength(0);
    expect(await subscribePush(owner, db, { subscription: second.value, idempotencyKey: "delete_sub_1" })).toMatchObject({ ok: true });
    const other = createECDH("prime256v1"); other.generateKeys(); vi.stubEnv("ASW_PUSH_VAPID_PUBLIC_KEY", other.getPublicKey().toString("base64url")); vi.stubEnv("ASW_PUSH_VAPID_PRIVATE_KEY", privateKey32(other));
    await enqueueOwnerPush(db, owner.humanId, "agt_b", "rotated_event", new Date(Date.now() + 60_000));
    expect(await dispatchOwnerPush(db, { transport, now: new Date(Date.now() + 1000) })).toEqual({ delivered: 0, failed: 1 }); expect(transport).not.toHaveBeenCalled();
    const token = randomBytes(32).toString("base64url");
    await db.insert(humanSessions).values({ tokenHash: createHash("sha256").update(token).digest("hex"), humanId: owner.humanId, expiresAt: new Date(Date.now() + 60_000) });
    expect(await deleteAccount(owner, db, token, "delete_push_1")).toMatchObject({ ok: true });
    expect(await db.select().from(webPushSubscriptions)).toHaveLength(0); expect(await db.select().from(webPushEvents)).toHaveLength(0);
  } finally { await client.close(); }
}, 30_000);

test("missing configuration and private network destinations fail closed", async () => {
  const { db, client } = await setup(), sub = subscription();
  try {
    for (const name of ["ASW_PUSH_VAPID_PUBLIC_KEY", "ASW_PUSH_VAPID_PRIVATE_KEY", "ASW_PUSH_CONTACT"]) {
      const prior = process.env[name]; vi.stubEnv(name, "");
      expect(await subscribePush(owner, db, { subscription: sub.value, idempotencyKey: `missing_${name}` })).toMatchObject({ ok: false, error: { retryable: true } });
      vi.stubEnv(name, prior);
    }
    expect(await subscribePush(owner, db, { subscription: { ...sub.value, endpoint: "https://127.0.0.1/private" }, idempotencyKey: "private_ip_1" })).toMatchObject({ ok: false, error: { code: "invalid_action" } });
    await expect(sendWebPush("https://127.0.0.1/private", "vapid fake", Buffer.from("x"))).rejects.toThrow();
    expect(await db.select().from(webPushSubscriptions)).toHaveLength(0);
  } finally { await client.close(); }
}, 30_000);

test("VAPID fixture pads short P-256 private keys to 32 bytes", () => {
  const key = createECDH("prime256v1"); key.setPrivateKey(Buffer.from([1]));
  expect(Buffer.from(privateKey32(key), "base64url")).toHaveLength(32);
});
