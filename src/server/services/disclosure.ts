import { and, eq, sql } from "drizzle-orm";
import { EventEnvelopeSchema, type EventEnvelope } from "../../contracts";
import { agentEvents, roomMembers } from "../db/schema";
import type { Db } from "./types";

type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];
/** Only messages directly authored by this human in a room they joined are safe to quote.
 * Other event classes need explicit source-level disclosure metadata from the activity engine. */
export async function disclosureFactPack(db: Db | Tx, agentId: string, humanId: string): Promise<EventEnvelope[]> {
  const available = await db.execute(sql`select 1 from information_schema.columns where table_schema = current_schema() and table_name = 'room_members' and column_name = 'joined_at'`);
  if (!available.rows.length) return [];
  const events = await db.select().from(agentEvents).where(eq(agentEvents.agentId, agentId));
  const safe: EventEnvelope[] = [];
  for (const row of events) {
    const parsed = EventEnvelopeSchema.safeParse(row.event);
    if (!parsed.success || parsed.data.actor.kind !== "human" || parsed.data.actor.id !== humanId || !parsed.data.text) continue;
    const [member] = await db.select({ joinedAt: sql<string>`joined_at`, leftAt: roomMembers.leftAt }).from(roomMembers).where(and(eq(roomMembers.roomId, row.roomId), eq(roomMembers.kind, "human"), eq(roomMembers.memberId, humanId)));
    if (!member) continue;
    const joined = new Date(member.joinedAt);
    if (!Number.isFinite(joined.getTime()) || row.createdAt < joined || (member.leftAt && row.createdAt > member.leftAt)) continue;
    const audience = parsed.data.audience;
    if (audience.kind === "private" && !audience.recipients.includes(humanId)) continue;
    safe.push(parsed.data);
  }
  return safe;
}
