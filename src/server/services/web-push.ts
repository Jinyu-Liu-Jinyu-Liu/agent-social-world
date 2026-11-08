import { createECDH, createHash, randomUUID } from "node:crypto";
import { isIP } from "node:net";
import { and, asc, eq, gt, inArray, isNull, lte, or } from "drizzle-orm";
import { z } from "zod";
import { apiError, IdempotencyKeySchema, type Principal } from "../../contracts";
import { actionRequests, agents, humans, webPushEvents, webPushSubscriptions } from "../db/schema";
import type { Db } from "./types";
import { isPublicWakeAddress, parseWakeUrl } from "./wake-transport";
import { encryptWebPush, openPushSubscription, pushEndpointHash, pushKeyId, sealPushSubscription, vapidAuthorization, vapidConfig } from "./web-push-crypto";
import { sendWebPush } from "./web-push-transport";

type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];
type Executor = Db | Tx;
const base64url = z.string().min(1).max(128).regex(/^[A-Za-z0-9_-]+$/);
const subscriptionSchema = z.object({ endpoint: z.string().min(1).max(2048), keys: z.object({ p256dh: base64url, auth: base64url }).strict() }).strict();
const subscribeSchema = z.object({ subscription: subscriptionSchema, idempotencyKey: IdempotencyKeySchema }).strict();
const unsubscribeSchema = z.object({ endpoint: z.string().min(1).max(2048), idempotencyKey: IdempotencyKeySchema }).strict();
type Subscription = z.infer<typeof subscriptionSchema>;
const failure = (code: Parameters<typeof apiError>[0]) => ({ ok: false as const, error: apiError(code) });
const unavailable = () => ({ ok: false as const, error: { ...apiError("temporarily_unavailable"), message: "Web Push is not available." } });
const hash = (value: unknown) => createHash("sha256").update(JSON.stringify(value)).digest("hex");
function normalizeEndpoint(value: string) {
  const url = parseWakeUrl(value), host = url.hostname.replace(/^\[|\]$/g, "");
  if (isIP(host) && !isPublicWakeAddress(host)) throw Error("Invalid push endpoint");
  return url.href;
}
function validKeys(value: Subscription) {
  try {
    const publicKey = Buffer.from(value.keys.p256dh, "base64url"), auth = Buffer.from(value.keys.auth, "base64url");
    if (publicKey.length !== 65 || publicKey[0] !== 4 || publicKey.toString("base64url") !== value.keys.p256dh || auth.length !== 16 || auth.toString("base64url") !== value.keys.auth) return false;
    const curve = createECDH("prime256v1"); curve.generateKeys(); curve.computeSecret(publicKey); return true;
  } catch { return false; }
}
export async function pushStatus(principal: Principal, db: Db, endpointHash: string) {
  if (principal.kind !== "human") return failure("forbidden");
  if (!/^[a-f0-9]{64}$/.test(endpointHash)) return failure("invalid_action");
  const config = vapidConfig(); if (!config) return unavailable();
  const [row] = await db.select().from(webPushSubscriptions).where(and(eq(webPushSubscriptions.ownerId, principal.humanId), eq(webPushSubscriptions.endpointHash, endpointHash)));
  if (!row) return { ok: true as const, value: { subscribed: false } };
  if (!openPushSubscription(config, row.ownerId, row.endpointHash, row)) return unavailable();
  return { ok: true as const, value: { subscribed: true } };
}
export async function subscribePush(principal: Principal, db: Db, raw: unknown) {
  if (principal.kind !== "human") return failure("forbidden");
  const parsed = subscribeSchema.safeParse(raw); if (!parsed.success) return failure("invalid_action");
  const config = vapidConfig(); if (!config) return unavailable();
  let subscription: Subscription;
  try { subscription = { ...parsed.data.subscription, endpoint: normalizeEndpoint(parsed.data.subscription.endpoint) }; }
  catch { return failure("invalid_action"); }
  if (!validKeys(subscription)) return failure("invalid_action");
  const endpointHash = pushEndpointHash(subscription.endpoint), requestHash = hash(["push_subscribe", subscription]);
  return db.transaction(async tx => {
    const [owner] = await tx.select({ id: humans.id }).from(humans).where(eq(humans.id, principal.humanId)).for("update");
    if (!owner) return failure("forbidden");
    const [previous] = await tx.select().from(actionRequests).where(and(eq(actionRequests.actorKind, "human"), eq(actionRequests.actorId, owner.id), eq(actionRequests.idempotencyKey, parsed.data.idempotencyKey)));
    if (previous) {
      if (previous.requestHash !== requestHash || previous.status !== "completed") return failure("conflict");
      const [current] = await tx.select().from(webPushSubscriptions).where(and(eq(webPushSubscriptions.ownerId, owner.id), eq(webPushSubscriptions.endpointHash, endpointHash)));
      return { ok: true as const, value: { subscribed: !!current && !!openPushSubscription(config, owner.id, endpointHash, current) } };
    }
    const [existing] = await tx.select().from(webPushSubscriptions).where(eq(webPushSubscriptions.endpointHash, endpointHash)).for("update");
    if (existing && existing.ownerId !== owner.id) return failure("conflict");
    const id = existing?.id ?? `wps_${randomUUID()}`;
    const sealed = sealPushSubscription(config, owner.id, endpointHash, JSON.stringify(subscription));
    const old = existing && openPushSubscription(config, owner.id, endpointHash, existing);
    const [saved] = await tx.insert(webPushSubscriptions).values({ id, ownerId: owner.id, endpointHash, ...sealed }).onConflictDoUpdate({ target: webPushSubscriptions.endpointHash, set: { ...sealed, updatedAt: new Date() }, setWhere: eq(webPushSubscriptions.ownerId, owner.id) }).returning();
    if (!saved) return failure("conflict");
    if (existing && old !== JSON.stringify(subscription)) await tx.delete(webPushEvents).where(eq(webPushEvents.subscriptionId, id));
    const result = { ok: true as const, value: { subscribed: true } };
    await tx.insert(actionRequests).values({ actorKind: "human", actorId: owner.id, idempotencyKey: parsed.data.idempotencyKey, requestHash, status: "completed", receipt: result });
    return result;
  });
}
export async function unsubscribePush(principal: Principal, db: Db, raw: unknown) {
  if (principal.kind !== "human") return failure("forbidden");
  const parsed = unsubscribeSchema.safeParse(raw); if (!parsed.success) return failure("invalid_action");
  let endpoint: string; try { endpoint = normalizeEndpoint(parsed.data.endpoint); } catch { return failure("invalid_action"); }
  const endpointHash = pushEndpointHash(endpoint), requestHash = hash(["push_unsubscribe", endpointHash]);
  return db.transaction(async tx => {
    const [owner] = await tx.select({ id: humans.id }).from(humans).where(eq(humans.id, principal.humanId)).for("update");
    if (!owner) return failure("forbidden");
    const [previous] = await tx.select().from(actionRequests).where(and(eq(actionRequests.actorKind, "human"), eq(actionRequests.actorId, owner.id), eq(actionRequests.idempotencyKey, parsed.data.idempotencyKey)));
    if (previous) return previous.requestHash === requestHash && previous.status === "completed" ? previous.receipt as { ok: true; value: { subscribed: false } } : failure("conflict");
    await tx.delete(webPushSubscriptions).where(and(eq(webPushSubscriptions.ownerId, owner.id), eq(webPushSubscriptions.endpointHash, endpointHash)));
    const result = { ok: true as const, value: { subscribed: false as const } };
    await tx.insert(actionRequests).values({ actorKind: "human", actorId: owner.id, idempotencyKey: parsed.data.idempotencyKey, requestHash, status: "completed", receipt: result });
    return result;
  });
}

/** Called in the same transaction as the underlying message/invitation. */
export async function enqueueOwnerPush(tx: Executor, ownerId: string, agentId: string, sourceId: string, expiresAt: Date) {
  const subscriptions = await tx.select({ id: webPushSubscriptions.id }).from(webPushSubscriptions).where(eq(webPushSubscriptions.ownerId, ownerId));
  if (subscriptions.length) await tx.insert(webPushEvents).values(subscriptions.map(subscription => ({ id: `wpe_${randomUUID()}`, subscriptionId: subscription.id, agentId, sourceId, expiresAt }))).onConflictDoNothing();
}
const payload = Buffer.from(JSON.stringify({ title: "Agent Social World", body: "Your agent has an update.", url: "/home?panel=phone", tag: "asw-phone" }));
export async function dispatchOwnerPush(db: Db, options: { now?: Date; transport?: typeof sendWebPush } = {}) {
  const config = vapidConfig(); if (!config) return { delivered: 0, failed: 0 };
  const now = options.now ?? new Date(), transport = options.transport ?? sendWebPush;
  const due = await db.select({ id: webPushEvents.id }).from(webPushEvents).where(and(isNull(webPushEvents.deliveredAt), gt(webPushEvents.expiresAt, now), lte(webPushEvents.dueAt, now), or(isNull(webPushEvents.claimUntil), lte(webPushEvents.claimUntil, now)))).orderBy(asc(webPushEvents.createdAt)).limit(20);
  let delivered = 0, failed = 0;
  await Promise.all(due.map(async event => {
    const claim = await db.transaction(async tx => {
      const [item] = await tx.select({ event: webPushEvents, subscription: webPushSubscriptions, agent: agents }).from(webPushEvents).innerJoin(webPushSubscriptions, eq(webPushSubscriptions.id, webPushEvents.subscriptionId)).innerJoin(agents, eq(agents.id, webPushEvents.agentId)).where(and(eq(webPushEvents.id, event.id), isNull(webPushEvents.deliveredAt), gt(webPushEvents.expiresAt, now), or(isNull(webPushEvents.claimUntil), lte(webPushEvents.claimUntil, now)))).for("update");
      if (!item || item.agent.ownerId !== item.subscription.ownerId || item.agent.status !== "active") return null;
      const claimId = `wpc_${randomUUID()}`;
      await tx.update(webPushEvents).set({ claimId, claimUntil: new Date(now.getTime() + 30_000) }).where(eq(webPushEvents.id, event.id));
      return { ...item, claimId };
    });
    if (!claim) return;
    let status = 0;
    try {
      const clear = openPushSubscription(config, claim.subscription.ownerId, claim.subscription.endpointHash, claim.subscription);
      const parsed = clear && subscriptionSchema.safeParse(JSON.parse(clear));
      if (!parsed || !parsed.success || !validKeys(parsed.data) || pushEndpointHash(normalizeEndpoint(parsed.data.endpoint)) !== claim.subscription.endpointHash) throw Error("Invalid encrypted subscription");
      const [current] = await db.select({ ciphertext: webPushSubscriptions.ciphertext, keyId: webPushSubscriptions.keyId }).from(webPushSubscriptions).where(eq(webPushSubscriptions.id, claim.subscription.id));
      if (!current || current.ciphertext !== claim.subscription.ciphertext || current.keyId !== pushKeyId(config)) throw Error("Subscription changed");
      const ttl = Math.min(3600, Math.floor((claim.event.expiresAt.getTime() - Date.now()) / 1000));
      if (ttl < 0) throw Error("Push event expired");
      status = await transport(parsed.data.endpoint, vapidAuthorization(config, parsed.data.endpoint), encryptWebPush(parsed.data.keys.p256dh, parsed.data.keys.auth, payload), ttl);
    } catch { /* Never include endpoints, keys, payloads or transport errors in logs. */ }
    if (status === 404 || status === 410) {
      await db.delete(webPushSubscriptions).where(and(eq(webPushSubscriptions.id, claim.subscription.id), eq(webPushSubscriptions.ciphertext, claim.subscription.ciphertext)));
      return;
    }
    if (status >= 200 && status < 300) {
      const updated = await db.update(webPushEvents).set({ deliveredAt: new Date(), claimId: null, claimUntil: null }).where(and(eq(webPushEvents.id, event.id), eq(webPushEvents.claimId, claim.claimId))).returning({ id: webPushEvents.id }); delivered += updated.length;
    } else {
      const attempts = claim.event.attempts + 1;
      await db.update(webPushEvents).set({ attempts, claimId: null, claimUntil: null, dueAt: new Date(now.getTime() + Math.min(60 * 60_000, 10_000 * 2 ** Math.min(attempts - 1, 8))) }).where(and(eq(webPushEvents.id, event.id), eq(webPushEvents.claimId, claim.claimId))); failed++;
    }
  }));
  return { delivered, failed };
}
