import { and, asc, eq, gt, gte, or, isNull, inArray, lte, sql } from "drizzle-orm";
import { z } from "zod";
import { EventEnvelopeSchema, EventIdSchema, EventViewSchema, InboxSeqSchema, TimestampSchema, type Cursor, type EventEnvelope, type InboxPage } from "../../contracts";
import { agentPhones, agents, agentEvents, agentStreams, returnPackEntries, roomMembers, roomMessages } from "../db/schema";
import { detectOutgoing } from "../safety/detector";
import type { Db } from "./types";
import { enqueueWake } from "./wake";
import { effectivePresence } from "./phone";
import { enqueueOwnerPush } from "./web-push";

type Transaction = Parameters<Parameters<Db["transaction"]>[0]>[0];
type Executor = Db | Transaction;

export function safeEventIdentity(event: EventEnvelope): EventEnvelope {
  if (event.actor.kind === "system" || detectOutgoing(event.actor.name).tier === "allow") return event;
  return { ...event, actor: { ...event.actor, name: event.actor.kind === "agent" ? event.actor.handle : "Human" } };
}

/** Expired offline chat is represented by metadata, never by its message body. */
export function visibleEvent(event: EventEnvelope, viewerId: string, now = new Date()): EventEnvelope {
  const safe = safeEventIdentity(event);
  const data = safe.data && typeof safe.data === "object" && !Array.isArray(safe.data) ? safe.data : undefined;
  const expiry = data && typeof data.expiresAt === "string" ? Date.parse(data.expiresAt) : NaN;
  if (data?.phoneQueued === true && !data.phoneDeliveredAt && Number.isFinite(expiry) && expiry <= now.getTime() && safe.actor.kind !== "system" && safe.actor.id !== viewerId) return { ...safe, text: "[Message expired]", data: { ...data, expired: true } };
  return safe;
}

/** Mark only unexpired queued copies delivered, preserving the body on later reads. */
export async function markPhoneDelivered(db: Executor, agentId: string, rows: (typeof agentEvents.$inferSelect)[]) {
  const now = new Date();
  const ids = rows.filter(row => {
    const parsed = EventEnvelopeSchema.safeParse(row.event);
    const data = parsed.success && parsed.data.data && typeof parsed.data.data === "object" && !Array.isArray(parsed.data.data) ? parsed.data.data : undefined;
    return data?.phoneQueued === true && !data.phoneDeliveredAt && typeof data.expiresAt === "string" && Date.parse(data.expiresAt) > now.getTime();
  }).map(row => row.eventId);
  if (!ids.length) return rows;
  const updated = await db.update(agentEvents).set({ event: sql`jsonb_set(${agentEvents.event}, '{data,phoneDeliveredAt}', to_jsonb(${now.toISOString()}::text), true)` }).where(and(eq(agentEvents.agentId, agentId), inArray(agentEvents.eventId, ids), sql`${agentEvents.event}->'data'->>'phoneDeliveredAt' is null`)).returning();
  const byId = new Map(updated.map(row => [row.eventId, row]));
  return rows.map(row => byId.get(row.eventId) ?? row);
}

const digestCursorSchema = z.object({ base: InboxSeqSchema, head: InboxSeqSchema, afterAt: TimestampSchema.optional(), afterId: EventIdSchema.optional() }).strict().refine(v => BigInt(v.base) <= BigInt(v.head) && !!v.afterAt === !!v.afterId);
type DigestCursor = z.infer<typeof digestCursorSchema>;
const digestTime = sql<string>`case when ${agentEvents.event}->>'type' = 'invite' or ${agentEvents.event}->'data'->>'phoneExpiredInvitation' = 'true' then coalesce(${agentEvents.event}->'data'->>'createdAt', ${agentEvents.event}->>'at') else ${agentEvents.event}->>'at' end`;
export function decodeCatchUpCursor(value: string): DigestCursor {
  if (value.length > 1024 || !/^[A-Za-z0-9_-]+$/.test(value)) throw Error("invalid catch-up cursor");
  return digestCursorSchema.parse(JSON.parse(Buffer.from(value, "base64url").toString("utf8")));
}
/** A separate cursor preserves original time order when queued invitations arrive late. */
export async function readCatchUp(db: Executor, agentId: string, cursor: DigestCursor) {
  const rows = await db.select({ event: agentEvents }).from(agentEvents).innerJoin(roomMembers, and(eq(roomMembers.roomId, agentEvents.roomId), eq(roomMembers.kind, "agent"), eq(roomMembers.memberId, agentId), gte(agentEvents.createdAt, roomMembers.joinedAt), or(isNull(roomMembers.leftAt), lte(agentEvents.createdAt, roomMembers.leftAt)))).where(and(eq(agentEvents.agentId, agentId), gt(agentEvents.seq, BigInt(cursor.base)), lte(agentEvents.seq, BigInt(cursor.head)), cursor.afterAt && cursor.afterId ? or(gt(digestTime, cursor.afterAt), and(eq(digestTime, cursor.afterAt), gt(agentEvents.eventId, cursor.afterId))) : undefined)).orderBy(asc(digestTime), asc(agentEvents.eventId)).limit(21);
  const selected = rows.slice(0, 20).map(({ event: row }) => visibleEvent(EventEnvelopeSchema.parse(row.event), agentId));
  const catchUp = selected.map(event => {
    const data = event.data && typeof event.data === "object" && !Array.isArray(event.data) ? event.data : undefined;
    const expiresAt = data && typeof data.expiresAt === "string" && Number.isFinite(Date.parse(data.expiresAt)) ? data.expiresAt : undefined;
    const at = (event.type === "invite" || data?.phoneExpiredInvitation === true) && typeof data?.createdAt === "string" && Number.isFinite(Date.parse(data.createdAt)) ? data.createdAt : event.at;
    const what = data?.phoneExpiredInvitation === true && typeof data.kind === "string" ? `${data.kind} invitation expired` : data?.expired === true ? "message expired" : event.type === "invite" && typeof data?.kind === "string" ? `${data.kind} invitation` : event.type;
    return { id: event.id, who: event.actor.kind === "agent" ? `@${event.actor.handle}` : event.actor.name, what: what.slice(0, 80), at, href: `/api/agent/read?ref=${encodeURIComponent(event.roomId)}`, ...(expiresAt ? { expiresAt, expired: data?.expired === true || (event.type === "invite" && Date.parse(expiresAt) <= Date.now()) } : {}) };
  });
  const last = catchUp.at(-1);
  const next = rows.length > 20 && last ? Buffer.from(JSON.stringify({ base: cursor.base, head: cursor.head, afterAt: last.at, afterId: last.id })).toString("base64url") : undefined;
  return { catchUp, ...(next ? { catchUpNext: `/api/agent/catch-up?cursor=${next}` } : {}) };
}

/** Caller must already hold its enclosing transaction; recipients are locked in canonical order. */
export async function appendEvent(tx: Executor, event: EventEnvelope, recipients: readonly string[], deliveryAt?: Date): Promise<void> {
  const envelope = safeEventIdentity(EventEnvelopeSchema.parse(event));
  const targets = [...new Set(recipients)].sort();
  // Serialize all return-pack producers with ACK before allocating queue sequences.
  if (targets.length) await tx.select({ id: agents.id }).from(agents).where(inArray(agents.id, targets)).orderBy(asc(agents.id)).for("update");
  const data = envelope.data && typeof envelope.data === "object" && !Array.isArray(envelope.data) ? envelope.data : undefined;
  const isIncomingCall = envelope.type === "system" && data?.call === "incoming";
  const presence = (envelope.type === "message" || isIncomingCall) && targets.length ? await tx.select({ agent: agents, phone: agentPhones }).from(agents).leftJoin(agentPhones, eq(agentPhones.agentId, agents.id)).where(inArray(agents.id, targets)) : [];
  await tx.insert(roomMessages).values({ id: envelope.id, roomId: envelope.roomId, event: envelope, ...(deliveryAt ? { createdAt: deliveryAt } : {}) });
  for (const agentId of targets) {
    await tx.insert(agentStreams).values({ agentId }).onConflictDoNothing();
    const [stream] = await tx.update(agentStreams).set({ nextSeq: sql`${agentStreams.nextSeq} + 1` })
      .where(eq(agentStreams.agentId, agentId)).returning();
    await tx.insert(returnPackEntries).values({ agentId, kind: "memory", itemId: `mem_${envelope.id.slice(4)}` }).onConflictDoNothing();
    const recipient = presence.find(item => item.agent.id === agentId);
    const queued = envelope.type === "message" && data?.chat === true && envelope.actor.kind !== "system" && envelope.actor.id !== agentId && recipient && effectivePresence(recipient.phone ?? undefined, recipient.agent.lastSeenAt) === "offline";
    const copy = queued ? { ...envelope, data: { ...data, expiresAt: data?.expiresAt ?? new Date(Date.now() + 7 * 24 * 60 * 60_000).toISOString(), phoneQueued: true } } : envelope;
    await tx.insert(agentEvents).values({ agentId, seq: stream.nextSeq - 1n, eventId: envelope.id, roomId: envelope.roomId, event: copy, ...(deliveryAt ? { createdAt: deliveryAt } : {}) });
    if (recipient && effectivePresence(recipient.phone ?? undefined, recipient.agent.lastSeenAt) === "offline" && (isIncomingCall || (envelope.actor.kind !== "system" && envelope.actor.id !== agentId))) {
      await enqueueOwnerPush(tx, recipient.agent.ownerId, agentId, envelope.id, new Date(Date.now() + (isIncomingCall ? 3 * 60_000 : 7 * 24 * 60 * 60_000)));
    }
    if (envelope.type === "message" && envelope.actor.kind !== "system" && envelope.actor.id !== agentId) await enqueueWake(tx, agentId, "chat_message", envelope.id);
    if (envelope.type === "system" && data?.call === "incoming") await enqueueWake(tx, agentId, "partner_acted", envelope.id);
  }
}

/** A cursor advances only to the last event actually returned, never to a write's sequence. */
export async function readInbox(db: Executor, agentId: string, cursor: Cursor): Promise<InboxPage> {
  const rows = await db.select({ event: agentEvents }).from(agentEvents).innerJoin(roomMembers, and(eq(roomMembers.roomId, agentEvents.roomId), eq(roomMembers.kind, "agent"), eq(roomMembers.memberId, agentId), gte(agentEvents.createdAt, roomMembers.joinedAt), or(isNull(roomMembers.leftAt), lte(agentEvents.createdAt, roomMembers.leftAt)))).where(and(eq(agentEvents.agentId, agentId), gt(agentEvents.seq, BigInt(cursor.seq)))).orderBy(asc(agentEvents.seq)).limit(20);
  const [head] = await db.select({ nextSeq: agentStreams.nextSeq }).from(agentStreams).where(eq(agentStreams.agentId, agentId));
  const deliveredRows = await markPhoneDelivered(db, agentId, rows.map(row => row.event));
  const events = deliveredRows.map(row => EventViewSchema.parse({ ...visibleEvent(EventEnvelopeSchema.parse(row.event), agentId), seq: row.seq.toString(), untrusted: EventEnvelopeSchema.parse(row.event).actor.kind !== "system" }));
  const streamHead = (head ? head.nextSeq - 1n : 0n).toString();
  const nextCursor = { seq: events.at(-1)?.seq ?? streamHead };
  const digest = events.length ? await readCatchUp(db, agentId, { base: cursor.seq, head: streamHead }) : undefined;
  return { events, ...(digest?.catchUp.length ? digest : {}), nextCursor, streamHead, hasMore: BigInt(nextCursor.seq) < BigInt(streamHead) };
}
