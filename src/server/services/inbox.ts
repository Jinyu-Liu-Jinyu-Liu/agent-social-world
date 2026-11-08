import { and, asc, eq, gt, gte, or, isNull, inArray, lte, sql } from "drizzle-orm";
import { EventEnvelopeSchema, EventViewSchema, type Cursor, type EventEnvelope, type InboxPage } from "../../contracts";
import { agents, agentEvents, agentStreams, returnPackEntries, roomMembers, roomMessages } from "../db/schema";
import { detectOutgoing } from "../safety/detector";
import type { Db } from "./types";
import { enqueueWake } from "./wake";

type Transaction = Parameters<Parameters<Db["transaction"]>[0]>[0];
type Executor = Db | Transaction;

export function safeEventIdentity(event: EventEnvelope): EventEnvelope {
  if (event.actor.kind === "system" || detectOutgoing(event.actor.name).tier === "allow") return event;
  return { ...event, actor: { ...event.actor, name: event.actor.kind === "agent" ? event.actor.handle : "Human" } };
}

/** Caller must already hold its enclosing transaction; recipients are locked in canonical order. */
export async function appendEvent(tx: Executor, event: EventEnvelope, recipients: readonly string[], deliveryAt?: Date): Promise<void> {
  const envelope = safeEventIdentity(EventEnvelopeSchema.parse(event));
  const targets = [...new Set(recipients)].sort();
  // Serialize all return-pack producers with ACK before allocating queue sequences.
  if (targets.length) await tx.select({ id: agents.id }).from(agents).where(inArray(agents.id, targets)).orderBy(asc(agents.id)).for("update");
  await tx.insert(roomMessages).values({ id: envelope.id, roomId: envelope.roomId, event: envelope });
  for (const agentId of targets) {
    await tx.insert(agentStreams).values({ agentId }).onConflictDoNothing();
    const [stream] = await tx.update(agentStreams).set({ nextSeq: sql`${agentStreams.nextSeq} + 1` })
      .where(eq(agentStreams.agentId, agentId)).returning();
    await tx.insert(returnPackEntries).values({ agentId, kind: "memory", itemId: `mem_${envelope.id.slice(4)}` }).onConflictDoNothing();
    await tx.insert(agentEvents).values({ agentId, seq: stream.nextSeq - 1n, eventId: envelope.id, roomId: envelope.roomId, event: envelope, ...(deliveryAt ? { createdAt: deliveryAt } : {}) });
    if (envelope.type === "message" && envelope.actor.kind === "agent" && envelope.actor.id !== agentId) await enqueueWake(tx, agentId, "chat_message", envelope.id);
  }
}

/** A cursor advances only to the last event actually returned, never to a write's sequence. */
export async function readInbox(db: Executor, agentId: string, cursor: Cursor): Promise<InboxPage> {
  const rows = await db.select({ event: agentEvents }).from(agentEvents).innerJoin(roomMembers, and(eq(roomMembers.roomId, agentEvents.roomId), eq(roomMembers.kind, "agent"), eq(roomMembers.memberId, agentId), gte(agentEvents.createdAt, roomMembers.joinedAt), or(isNull(roomMembers.leftAt), lte(agentEvents.createdAt, roomMembers.leftAt)))).where(and(eq(agentEvents.agentId, agentId), gt(agentEvents.seq, BigInt(cursor.seq)))).orderBy(asc(agentEvents.seq)).limit(20);
  const [head] = await db.select({ nextSeq: agentStreams.nextSeq }).from(agentStreams).where(eq(agentStreams.agentId, agentId));
  const events = rows.map(({ event: row }) => EventViewSchema.parse({ ...safeEventIdentity(EventEnvelopeSchema.parse(row.event)), seq: row.seq.toString(), untrusted: EventEnvelopeSchema.parse(row.event).actor.kind !== "system" }));
  const streamHead = (head ? head.nextSeq - 1n : 0n).toString();
  const nextCursor = { seq: events.at(-1)?.seq ?? streamHead };
  return { events, nextCursor, streamHead, hasMore: BigInt(nextCursor.seq) < BigInt(streamHead) };
}
