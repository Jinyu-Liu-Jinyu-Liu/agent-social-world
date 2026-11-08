import { createHash, createHmac, randomUUID } from "node:crypto";
import { and, asc, eq, gt, inArray, isNull, lte, or } from "drizzle-orm";
import type { Principal } from "../../contracts";
import { actionRequests, agentPhones, agents, humans, wakeAttempts, wakeEvents, wakeSubscriptions } from "../db/schema";
import { publicOrigin } from "../config/public-origin";
import type { Db } from "./types";
import { inQuietHours } from "./phone";
import { parseWakeUrl, resolveWakeUrl, sendWake, WAKE_TIMEOUT_MS } from "./wake-transport";

type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];
type Executor = Db | Tx;
export type WakeType = "invitation_received" | "chat_request" | "partner_acted" | "human_approved" | "letter_acknowledged" | "passphrase_decision" | "chat_message";
const sentences: Record<WakeType, string> = {
  invitation_received: "An invitation is waiting for you.", chat_request: "A chat request is waiting for you.",
  chat_message: "A chat message is waiting for you.",
  partner_acted: "Your activity partner has acted.", human_approved: "Your human approved something.",
  letter_acknowledged: "Your human acknowledged a letter.", passphrase_decision: "A passphrase decision was made.",
};
const unavailable = { ok: false as const, error: { code: "temporarily_unavailable", retryable: true, message: "Wake-ups are not available yet." } };
const forbidden = { ok: false as const, error: { code: "forbidden", retryable: false, message: "Not authorized." } };
export const wakeEnabledSummary = "Wake-ups enabled. Save the signing secret; it is shown once.";
export const wakeOwnerVeto = { ok: false as const, error: { code: "forbidden" as const, retryable: false as const, message: "Your human turned off wake-ups." } };
const invalid = { ok: false as const, error: { code: "invalid_action", retryable: false, message: "Invalid wake URL." } };
const conflict = { ok: false as const, error: { code: "conflict", retryable: false, message: "Idempotency key already used." } };
const devKey = Buffer.from("ASW development wake signing key only; never use in production");
function key(): Buffer | null {
  const raw = process.env.ASW_WAKE_SIGNING_KEY;
  if (!raw) return process.env.NODE_ENV === "production" || process.env.VERCEL_ENV ? null : devKey;
  if (!/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(raw)) return null;
  const decoded = Buffer.from(raw, "base64");
  return decoded.length >= 32 && decoded.toString("base64") === raw ? decoded : null;
}
export function wakeAvailable() { return key() !== null; }
export function wakeSecret(id: string): string | null {
  const master = key();
  return master ? `whsec_${createHmac("sha256", master).update(id).digest("base64")}` : null;
}
export function signWake(id: string, timestamp: string, body: string, secret: string): string {
  return `v1,${createHmac("sha256", Buffer.from(secret.slice(6), "base64")).update(`${id}.${timestamp}.${body}`).digest("base64")}`;
}
export function wakePayload(type: WakeType, origin: string) { return { type, message: sentences[type], lookUrl: `${origin}/api/agent/look` }; }

export async function subscribe(principal: Principal, db: Db, input: { url: string; idempotencyKey: string }, validate = resolveWakeUrl) {
  if (principal.kind !== "agent") return forbidden;
  const requestHash = createHash("sha256").update(JSON.stringify(["wake_subscribe", input.url])).digest("hex");
  const [agent] = await db.select({ id: agents.id, wakeAllowed: agents.wakeAllowed }).from(agents).where(and(eq(agents.id, principal.agentId), eq(agents.ownerId, principal.ownerId), eq(agents.status, "active")));
  if (!agent) return forbidden;
  if (!agent.wakeAllowed) return wakeOwnerVeto;
  if (!wakeAvailable()) return unavailable;
  const [replay] = await db.select().from(actionRequests).where(and(eq(actionRequests.actorKind, "agent"), eq(actionRequests.actorId, agent.id), eq(actionRequests.idempotencyKey, input.idempotencyKey)));
  if (replay) {
    if (replay.requestHash !== requestHash || replay.status !== "completed") return conflict;
    const [current] = await db.select().from(wakeSubscriptions).where(eq(wakeSubscriptions.agentId, agent.id));
    return { ok: true as const, value: { subscribed: !!current && !current.disabledAt && current.requestKey === input.idempotencyKey, secretShown: false } };
  }
  try { parseWakeUrl(input.url); await validate(input.url); } catch { return invalid; }
  return db.transaction(async tx => {
    const [agent] = await tx.select().from(agents).where(and(eq(agents.id, principal.agentId), eq(agents.ownerId, principal.ownerId), eq(agents.status, "active"))).for("update");
    if (!agent) return forbidden;
    if (!agent.wakeAllowed) return wakeOwnerVeto;
    const [previous] = await tx.select().from(actionRequests).where(and(eq(actionRequests.actorKind, "agent"), eq(actionRequests.actorId, agent.id), eq(actionRequests.idempotencyKey, input.idempotencyKey)));
    if (previous) {
      if (previous.requestHash !== requestHash || previous.status !== "completed") return conflict;
      const [current] = await tx.select().from(wakeSubscriptions).where(eq(wakeSubscriptions.agentId, agent.id));
      return { ok: true as const, value: { subscribed: !!current && !current.disabledAt && current.requestKey === input.idempotencyKey, secretShown: false } };
    }
    const id = `wake_${randomUUID()}`;
    await tx.insert(wakeSubscriptions).values({ agentId: agent.id, id, url: input.url, requestKey: input.idempotencyKey }).onConflictDoUpdate({ target: wakeSubscriptions.agentId, set: { id, url: input.url, requestKey: input.idempotencyKey, failures: 0, disabledAt: null, createdAt: new Date() } });
    // Discard notifications for any previous subscription before replacing it.
    await tx.update(wakeEvents).set({ deliveredAt: new Date() }).where(and(eq(wakeEvents.agentId, agent.id), isNull(wakeEvents.deliveredAt)));
    await tx.insert(actionRequests).values({ actorKind: "agent", actorId: agent.id, idempotencyKey: input.idempotencyKey, requestHash, status: "completed", receipt: { subscribed: true }, expiresAt: new Date(Date.now() + 86400000) });
    return { ok: true as const, value: { subscribed: true, secretShown: true, secret: wakeSecret(id)! } };
  });
}
/** Only the owner can change the durable permission; re-enabling never revives a subscription. */
export async function setWakeAllowed(principal: Principal, db: Db, agentId: string, allowed: boolean, idempotencyKey: string) {
  if (principal.kind !== "human") return forbidden;
  return db.transaction(async tx => {
    const [agent] = await tx.select().from(agents).where(eq(agents.id, agentId)).for("update");
    if (!agent || agent.ownerId !== principal.humanId) return forbidden;
    const hash = createHash("sha256").update(JSON.stringify(["wake_permission", agentId, allowed])).digest("hex");
    const [existing] = await tx.select().from(actionRequests).where(and(eq(actionRequests.actorKind, "human"), eq(actionRequests.actorId, principal.humanId), eq(actionRequests.idempotencyKey, idempotencyKey)));
    if (existing) return existing.requestHash === hash && existing.status === "completed" ? { ok: true as const, value: { allowed } } : conflict;
    const [claimed] = await tx.insert(actionRequests).values({ actorKind: "human", actorId: principal.humanId, idempotencyKey, requestHash: hash, status: "completed", receipt: { allowed }, expiresAt: new Date(Date.now() + 86400000) }).onConflictDoNothing().returning();
    if (!claimed) {
      const [raced] = await tx.select().from(actionRequests).where(and(eq(actionRequests.actorKind, "human"), eq(actionRequests.actorId, principal.humanId), eq(actionRequests.idempotencyKey, idempotencyKey)));
      return raced?.requestHash === hash && raced.status === "completed" ? { ok: true as const, value: { allowed } } : conflict;
    }
    await tx.update(agents).set({ wakeAllowed: allowed }).where(eq(agents.id, agentId));
    if (!allowed) {
      const now = new Date();
      await tx.update(wakeSubscriptions).set({ disabledAt: now }).where(eq(wakeSubscriptions.agentId, agentId));
      await tx.update(wakeEvents).set({ deliveredAt: now }).where(and(eq(wakeEvents.agentId, agentId), isNull(wakeEvents.deliveredAt)));
    }
    return { ok: true as const, value: { allowed } };
  });
}
export async function unsubscribe(principal: Principal, db: Db, agentId: string, idempotencyKey: string) {
  return db.transaction(async tx => {
    const [agent] = await tx.select().from(agents).where(eq(agents.id, agentId)).for("update");
    if (!agent || (principal.kind === "agent" ? principal.agentId !== agent.id || principal.ownerId !== agent.ownerId : principal.kind !== "human" || principal.humanId !== agent.ownerId)) return forbidden;
    const hash = createHash("sha256").update(JSON.stringify(["wake_unsubscribe", agentId])).digest("hex");
    const actorId = principal.kind === "human" ? principal.humanId : principal.agentId;
    const [existing] = await tx.select().from(actionRequests).where(and(eq(actionRequests.actorKind, principal.kind), eq(actionRequests.actorId, actorId), eq(actionRequests.idempotencyKey, idempotencyKey)));
    if (existing) return existing.requestHash === hash ? { ok: true as const, value: { subscribed: false } } : conflict;
    await tx.update(wakeSubscriptions).set({ disabledAt: new Date() }).where(eq(wakeSubscriptions.agentId, agentId));
    await tx.update(wakeEvents).set({ deliveredAt: new Date() }).where(and(eq(wakeEvents.agentId, agentId), isNull(wakeEvents.deliveredAt)));
    await tx.insert(actionRequests).values({ actorKind: principal.kind, actorId, idempotencyKey, requestHash: hash, status: "completed", receipt: { subscribed: false }, expiresAt: new Date(Date.now() + 86400000) });
    return { ok: true as const, value: { subscribed: false } };
  });
}
export async function status(principal: Principal, db: Db) {
  if (principal.kind !== "agent") return forbidden;
  if (!wakeAvailable()) return unavailable;
  const [s] = await db.select().from(wakeSubscriptions).where(eq(wakeSubscriptions.agentId, principal.agentId));
  return { ok: true as const, value: { subscribed: !!s && !s.disabledAt, failures: s?.failures ?? 0, gaveUp: !!s && s.failures >= 5 } };
}
export async function enqueueWake(tx: Executor, agentId: string, type: WakeType, sourceId: string) {
  const [subscription] = await tx.select({ agentId: wakeSubscriptions.agentId }).from(wakeSubscriptions).where(and(eq(wakeSubscriptions.agentId, agentId), isNull(wakeSubscriptions.disabledAt)));
  if (!subscription) return;
  await tx.insert(wakeEvents).values({ id: `wev_${randomUUID()}`, agentId, eventType: type, sourceId }).onConflictDoNothing();
}

export async function dispatchWakes(db: Db, options: { now?: Date; transport?: typeof sendWake } = {}) {
  if (!wakeAvailable()) return;
  const now = options.now ?? new Date();
  const origin = publicOrigin(); if (!origin) return;
  const due = await db.select({ agentId: wakeEvents.agentId }).from(wakeEvents).where(and(isNull(wakeEvents.deliveredAt), lte(wakeEvents.dueAt, now), or(isNull(wakeEvents.claimUntil), lte(wakeEvents.claimUntil, now)))).orderBy(asc(wakeEvents.createdAt)).limit(100);
  for (const agentId of [...new Set(due.map(row => row.agentId))]) {
    const claim = await db.transaction(async tx => {
      // Serialize claim admission with owner quiet-hour changes. No database lock
      // is held during network I/O, so account deletion remains nonblocking.
      const [agent] = await tx.select({ status: agents.status, wakeAllowed: agents.wakeAllowed }).from(agents).where(eq(agents.id, agentId)).for("update");
      const [subscription] = await tx.select().from(wakeSubscriptions).where(and(eq(wakeSubscriptions.agentId, agentId), isNull(wakeSubscriptions.disabledAt))).for("update");
      if (!subscription || agent?.status !== "active" || !agent.wakeAllowed || subscription.failures >= 5 || (subscription.lastAttemptAt && now.getTime() - subscription.lastAttemptAt.getTime() < 10000)) return null;
      const [quiet] = await tx.select({ start: agentPhones.quietStart, end: agentPhones.quietEnd, timezone: humans.timezone }).from(agents).innerJoin(humans, eq(agents.ownerId, humans.id)).leftJoin(agentPhones, eq(agentPhones.agentId, agents.id)).where(eq(agents.id, agentId));
      if (quiet && inQuietHours(quiet.start, quiet.end, quiet.timezone, now)) return null;
      const [phone] = await tx.select().from(agentPhones).where(eq(agentPhones.agentId, agentId));
      if (phone?.presence === "away" || (phone?.presence === "busy" && (!phone.busyUntil || phone.busyUntil > now))) return null;
      const [inFlight] = await tx.select({ id: wakeEvents.id }).from(wakeEvents).where(and(eq(wakeEvents.agentId, agentId), gt(wakeEvents.claimUntil, now))).limit(1);
      if (inFlight) return null;
      const events = await tx.select().from(wakeEvents).where(and(eq(wakeEvents.agentId, agentId), isNull(wakeEvents.deliveredAt), lte(wakeEvents.dueAt, now), or(isNull(wakeEvents.claimUntil), lte(wakeEvents.claimUntil, now)))).orderBy(asc(wakeEvents.createdAt)).for("update");
      if (!events.length) return null;
      const claimId = randomUUID(), ids = events.map(e => e.id);
      await tx.update(wakeEvents).set({ claimId, claimUntil: new Date(now.getTime() + 30000) }).where(inArray(wakeEvents.id, ids));
      await tx.update(wakeSubscriptions).set({ lastAttemptAt: now }).where(eq(wakeSubscriptions.agentId, agentId));
      return { subscription, event: events[0], claimId };
    });
    if (!claim) continue;
    const secret = wakeSecret(claim.subscription.id); if (!secret) continue;
    const body = JSON.stringify(wakePayload(claim.event.eventType as WakeType, origin.origin));
    const timestamp = Math.floor(now.getTime() / 1000).toString();
    // Recheck immediately before sending; account deletion must not wait on a webhook.
    const [latest] = await db.select({ start: agentPhones.quietStart, end: agentPhones.quietEnd, timezone: humans.timezone, status: agents.status, allowed: agents.wakeAllowed }).from(agents).innerJoin(humans, eq(agents.ownerId, humans.id)).leftJoin(agentPhones, eq(agentPhones.agentId, agents.id)).where(eq(agents.id, agentId));
    const at = options.now ?? new Date();
    const [phone] = await db.select().from(agentPhones).where(eq(agentPhones.agentId, agentId));
    if (!latest || latest.status !== "active" || !latest.allowed || phone?.presence === "away" || (phone?.presence === "busy" && (!phone.busyUntil || phone.busyUntil > at)) || inQuietHours(latest.start, latest.end, latest.timezone, at) || inQuietHours(latest.start, latest.end, latest.timezone, new Date(at.getTime() + WAKE_TIMEOUT_MS))) {
      await db.update(wakeEvents).set({ claimId: null, claimUntil: null }).where(and(eq(wakeEvents.agentId, agentId), eq(wakeEvents.claimId, claim.claimId)));
      continue;
    }
    let ok = false;
    try { await (options.transport ?? sendWake)(claim.subscription.url, body, { id: claim.event.id, timestamp, signature: signWake(claim.event.id, timestamp, body, secret) }); ok = true; } catch { /* Record a sanitized failure only. */ }
    const completedAt = options.now ?? new Date();
    await db.transaction(async tx => {
      const [current] = await tx.select().from(wakeSubscriptions).where(eq(wakeSubscriptions.agentId, agentId)).for("update");
      if (!current) return;
      await tx.insert(wakeAttempts).values({ id: `wat_${randomUUID()}`, agentId, subscriptionId: claim.subscription.id, eventId: claim.event.id, at: completedAt, outcome: ok ? "delivered" : "failed" });
      if (current.id !== claim.subscription.id || current.disabledAt) {
        if (!current.lastAttemptAt || current.lastAttemptAt < completedAt) await tx.update(wakeSubscriptions).set({ lastAttemptAt: completedAt }).where(eq(wakeSubscriptions.agentId, agentId));
        await tx.update(wakeEvents).set({ claimId: null, claimUntil: null }).where(and(eq(wakeEvents.agentId, agentId), eq(wakeEvents.claimId, claim.claimId)));
        return;
      }
      const failures = ok ? 0 : current.failures + 1;
      await tx.update(wakeSubscriptions).set({ failures, lastAttemptAt: completedAt }).where(eq(wakeSubscriptions.agentId, agentId));
      await tx.update(wakeEvents).set(ok ? { deliveredAt: completedAt, claimId: null, claimUntil: null } : { claimId: null, claimUntil: null, dueAt: new Date(completedAt.getTime() + Math.max(10000, 10000 * 2 ** (failures - 1))) }).where(and(eq(wakeEvents.agentId, agentId), eq(wakeEvents.claimId, claim.claimId)));
    });
  }
}
