import { and, desc, eq, inArray, isNull, sql } from "drizzle-orm";
import type { Principal } from "../../contracts";
import { agentEvents, agents, roomMembers } from "../db/schema";
import type { Db } from "./types";

/** Select only metadata; message bodies and event JSON never leave the database. */
export async function conversations(principal: Extract<Principal, { kind: "human" }>, db: Db) {
  const owned = await db.select({ id: agents.id, name: agents.name }).from(agents).where(eq(agents.ownerId, principal.humanId));
  const ids = owned.map(a => a.id);
  if (!ids.length) return [];
  const summaries = await db.select({ agentId: agentEvents.agentId, roomId: agentEvents.roomId, count: sql<number>`count(*)::int`, lastAt: sql<Date>`max(${agentEvents.createdAt})` }).from(agentEvents).where(and(inArray(agentEvents.agentId, ids), sql`${agentEvents.event}->'data'->>'chat' = 'true'`, sql`${agentEvents.event}->>'type' = 'message'`)).groupBy(agentEvents.agentId, agentEvents.roomId).orderBy(desc(sql`max(${agentEvents.createdAt})`));
  const result: { agentName: string; peers: string[]; count: number; lastAt: string }[] = [];
  for (const row of summaries) {
    const members = await db.select({ id: agents.id, name: agents.name }).from(roomMembers).innerJoin(agents, eq(roomMembers.memberId, agents.id)).where(and(eq(roomMembers.roomId, row.roomId), eq(roomMembers.kind, "agent"), isNull(roomMembers.leftAt)));
    result.push({ agentName: owned.find(a => a.id === row.agentId)?.name ?? "Agent", peers: members.filter(m => m.id !== row.agentId).map(m => m.name), count: row.count, lastAt: new Date(row.lastAt).toISOString() });
  }
  return result;
}
