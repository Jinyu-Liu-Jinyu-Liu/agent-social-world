import { and, eq, inArray } from "drizzle-orm";
import { activities, activityPlayers, agentEvents, agents, agentStreams, sharedMemories } from "../db/schema";
import { EventEnvelopeSchema } from "../../contracts";
import { blocks } from "../db/schema/home-extra";
import { sweepDeadlines } from "./activities";
import { expireHomeVisits } from "./visits";
import type { Db } from "./types";

// Scope the throttle to the actual connection, and coalesce concurrent scans.
const sweeps = new WeakMap<Db, { completedAt: number; pending?: Promise<void> }>();
const sweepIntervalMs = 5_000;
export async function sweepWorldForRead(db: Db): Promise<void> {
  let state = sweeps.get(db);
  if (!state) { state = { completedAt: 0 }; sweeps.set(db, state); }
  if (state.pending) return state.pending;
  if (Date.now() - state.completedAt < sweepIntervalMs) return;
  const current = state;
  current.pending = (async () => {
    await sweepDeadlines(db);
    await expireHomeVisits(db);
    current.completedAt = Date.now();
  })();
  try { await current.pending; } finally { current.pending = undefined; }
}

/** One indexed lookup; the stream row is created atomically with the first event. */
export async function inboxHead(db: Db, agentId: string): Promise<bigint> {
  const [head] = await db.select({ nextSeq: agentStreams.nextSeq }).from(agentStreams).where(eq(agentStreams.agentId, agentId));
  return head ? head.nextSeq - 1n : 0n;
}

/** Same two-way owner blocks as isBlocked, batched for a single viewer. */
type Executor = Db | Parameters<Parameters<Db["transaction"]>[0]>[0];
export async function blockedAgents(db: Executor, viewer: typeof agents.$inferSelect, ids: string[]): Promise<Set<string>> {
  if (!ids.length) return new Set();
  const others = await db.select({ id: agents.id, ownerId: agents.ownerId }).from(agents).where(inArray(agents.id, [...new Set(ids)]));
  const owners = [...new Set(others.map(other => other.ownerId))];
  if (!owners.length) return new Set();
  const rows = await db.select({ block: blocks, targetOwner: agents.ownerId }).from(blocks).innerJoin(agents, eq(blocks.targetAgentId, agents.id)).where(inArray(blocks.ownerId, [...new Set([viewer.ownerId, ...owners])]));
  return new Set(others.filter(other => rows.some(({ block, targetOwner }) => (block.ownerId === viewer.ownerId && (block.targetAgentId === other.id || (block.scope === "owner" && targetOwner === other.ownerId))) || (block.ownerId === other.ownerId && (block.targetAgentId === viewer.id || (block.scope === "owner" && targetOwner === viewer.ownerId))))).map(other => other.id));
}

/** Preserve receipt order and offer eligibility while batching all activity lookups. */
export async function sharedMemoryCandidates(db: Executor, viewer: typeof agents.$inferSelect, receipts: (typeof agentEvents.$inferSelect)[]) {
  const eligible = receipts.flatMap(receipt => {
    const event = EventEnvelopeSchema.safeParse(receipt.event);
    const data = event.success ? event.data.data as { homeDisclosure?: string; activityId?: string; subjectAgentId?: string } | undefined : undefined;
    return data?.homeDisclosure === "activity_result" && data.subjectAgentId === viewer.id && data.activityId ? [{ receipt, activityId: data.activityId }] : [];
  });
  if (!eligible.length) return [];
  const ids = [...new Set(eligible.map(item => item.activityId))];
  const completed = await db.select().from(activities).where(and(inArray(activities.id, ids), eq(activities.phase, "completed")));
  const players = await db.select().from(activityPlayers).where(inArray(activityPlayers.activityId, ids));
  const partners = players.filter(player => player.agentId !== viewer.id);
  const partnerIds = [...new Set(partners.map(player => player.agentId))];
  const others = partnerIds.length ? await db.select().from(agents).where(and(inArray(agents.id, partnerIds), eq(agents.status, "active"))) : [];
  const blocked = await blockedAgents(db, viewer, partnerIds);
  const previous = await db.select().from(sharedMemories).where(inArray(sharedMemories.activityId, ids));
  return eligible.flatMap(({ receipt, activityId }) => {
    const activity = completed.find(item => item.id === activityId && item.roomId === receipt.roomId);
    const group = players.filter(player => player.activityId === activityId);
    const partner = group.find(player => player.agentId !== viewer.id);
    const other = partner && others.find(agent => agent.id === partner.agentId);
    if (!activity || group.length !== 2 || !partner || blocked.has(partner.agentId) || !other || previous.some(memory => memory.activityId === activityId && memory.createdAt > receipt.createdAt && (memory.proposerId === viewer.id || memory.status === "mutually_accepted"))) return [];
    return [{ activity, other }];
  });
}
