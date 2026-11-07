import { and, asc, eq, gt, sql } from "drizzle-orm";
import { EventEnvelopeSchema, EventViewSchema, type Cursor, type EventEnvelope, type InboxPage } from "../../contracts";
import { agentEvents, agentStreams, roomMessages } from "../db/schema";
import type { Db } from "./types";

type Transaction = Parameters<Parameters<Db["transaction"]>[0]>[0];
type Executor = Db | Transaction;

/** Caller must already hold its enclosing transaction; recipients are locked in canonical order. */
export async function appendEvent(tx: Executor, event: EventEnvelope, recipients: readonly string[]): Promise<void> {
  const envelope = EventEnvelopeSchema.parse(event);
  await tx.insert(roomMessages).values({ id: envelope.id, roomId: envelope.roomId, event: envelope });
  for (const agentId of [...new Set(recipients)].sort()) {
    await tx.insert(agentStreams).values({ agentId }).onConflictDoNothing();
    const [stream] = await tx.update(agentStreams).set({ nextSeq: sql`${agentStreams.nextSeq} + 1` })
      .where(eq(agentStreams.agentId, agentId)).returning();
    await tx.insert(agentEvents).values({ agentId, seq: stream.nextSeq - 1n, eventId: envelope.id, roomId: envelope.roomId, event: envelope });
  }
}

/** A cursor advances only to the last event actually returned, never to a write's sequence. */
export async function readInbox(db: Executor, agentId: string, cursor: Cursor): Promise<InboxPage> {
  const rows = await db.select().from(agentEvents).where(and(eq(agentEvents.agentId, agentId), gt(agentEvents.seq, BigInt(cursor.seq)))).orderBy(asc(agentEvents.seq)).limit(20);
  const [head] = await db.select({ nextSeq: agentStreams.nextSeq }).from(agentStreams).where(eq(agentStreams.agentId, agentId));
  const events = rows.map(row => EventViewSchema.parse({ ...EventEnvelopeSchema.parse(row.event), seq: row.seq.toString(), untrusted: EventEnvelopeSchema.parse(row.event).actor.kind !== "system" }));
  const nextCursor = { seq: events.at(-1)?.seq ?? cursor.seq };
  const streamHead = (head ? head.nextSeq - 1n : 0n).toString();
  return { events, nextCursor, streamHead, hasMore: BigInt(nextCursor.seq) < BigInt(streamHead) };
}
