import { and, eq, inArray, or } from "drizzle-orm";
import { agents, dailyCycles, dailyRewards, friendshipStars, humans, placeVisits } from "../db/schema";
import { places } from "../../content/world/registry";
import { nextLocalMidnight } from "./budget";
import type { Db } from "./types";
import { friendships } from "./friendship";

type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];
export type DailyGoal = "explore" | "create" | "story";
// W130 can extend this single reward mapping and receipt with a currency grant.
export const DAILY_REWARDS: Record<DailyGoal, "badge" | "sticker"> = { explore: "sticker", create: "badge", story: "sticker" };

function nextCycleReset(now: Date, timezone: string, previous?: { resetsAt: Date; timezone: string }) {
 let resetsAt = nextLocalMidnight(now, timezone);
 if (previous && previous.timezone !== timezone) {
  // Keep the first changed-zone cycle at least as long as the old-zone day.
  const earliest = nextLocalMidnight(previous.resetsAt, previous.timezone);
  while (resetsAt < earliest) resetsAt = nextLocalMidnight(resetsAt, timezone);
 }
 return resetsAt;
}

/** Call only inside the same transaction as an already-authorized successful action. */
export async function earnDailyReward(tx: Tx, agentId: string, goal: DailyGoal, now = new Date()) {
 const [agent] = await tx.select({ timezone: humans.timezone }).from(agents).innerJoin(humans, eq(agents.ownerId, humans.id)).where(eq(agents.id, agentId)).for("update");
 if (!agent) throw new Error("Agent not found");
 await tx.insert(dailyCycles).values({ agentId, startedAt: now, resetsAt: nextLocalMidnight(now, agent.timezone), timezone: agent.timezone }).onConflictDoNothing();
 let [cycle] = await tx.select().from(dailyCycles).where(eq(dailyCycles.agentId, agentId)).for("update");
 if (now >= cycle.resetsAt) {
  const resetsAt = nextCycleReset(now, agent.timezone, cycle);
  [cycle] = await tx.update(dailyCycles).set({ startedAt: cycle.resetsAt, resetsAt, timezone: agent.timezone }).where(eq(dailyCycles.agentId, agentId)).returning();
 }
 await tx.insert(dailyRewards).values({ agentId, cycleStart: cycle.startedAt, goal, rewardKind: DAILY_REWARDS[goal], earnedAt: now }).onConflictDoNothing();
}
export async function recordFirstPlace(tx: Tx, agentId: string, placeId: string, now = new Date()) {
 if (!places.some(p => p.id === placeId)) return;
 const inserted = await tx.insert(placeVisits).values({ agentId, placeId, firstVisitedAt: now }).onConflictDoNothing().returning();
 if (inserted.length) await earnDailyReward(tx, agentId, "explore", now);
}
export async function recordFriendCreation(tx: Tx, players: string[], now = new Date()) {
 const relationships = await friendships(tx);
 const owners = players.length ? await tx.select({ id: agents.id, ownerId: agents.ownerId }).from(agents).where(inArray(agents.id, players)) : [];
 const ownerByAgent = new Map(owners.map(agent => [agent.id, agent.ownerId]));
 for (const player of [...players].sort()) {
  const owner = ownerByAgent.get(player);
  if (!owner) continue;
  const others = players.filter(id => id !== player && ownerByAgent.has(id) && ownerByAgent.get(id) !== owner);
  if (!others.length) continue;
  const active = relationships.some(relation => relation.stars > 0 && relation.agentIds.includes(player) && relation.agentIds.some(id => others.includes(id)));
  // Preserve old star-only records that predate encounter rows. When a derived
  // relationship exists, its current rating state is authoritative.
  const legacyCandidates = others.filter(other => !relationships.some(relation => relation.agentIds.includes(player) && relation.agentIds.includes(other)));
  const [legacy] = legacyCandidates.length ? await tx.select({ first: friendshipStars.firstAgent }).from(friendshipStars).where(or(and(eq(friendshipStars.firstAgent, player), inArray(friendshipStars.secondAgent, legacyCandidates)), and(eq(friendshipStars.secondAgent, player), inArray(friendshipStars.firstAgent, legacyCandidates)))).limit(1) : [];
  if (active || legacy) await earnDailyReward(tx, player, "create", now);
 }
}
/** Owner-scoped read; no cycle or reward is created by visiting the page. */
export async function dailyBoard(db: Db, ownerId: string, now = new Date()) {
 const owned = await db.select({ id: agents.id, name: agents.name, timezone: humans.timezone }).from(agents).innerJoin(humans, eq(agents.ownerId, humans.id)).where(eq(agents.ownerId, ownerId));
 const ids = owned.map(a => a.id);
 const cycles = ids.length ? await db.select().from(dailyCycles).where(inArray(dailyCycles.agentId, ids)) : [];
 const rewards = ids.length ? await db.select().from(dailyRewards).where(inArray(dailyRewards.agentId, ids)) : [];
 return owned.map(agent => {
  const previous = cycles.find(c => c.agentId === agent.id);
  const cycle = previous && previous.resetsAt > now ? previous : undefined;
  const goals = (Object.keys(DAILY_REWARDS) as DailyGoal[]).map(goal => ({ goal, reward: DAILY_REWARDS[goal], earned: !!cycle && rewards.some(r => r.agentId === agent.id && r.cycleStart.getTime() === cycle.startedAt.getTime() && r.goal === goal) }));
  return { id: agent.id, name: agent.name, resetsAt: (cycle?.resetsAt ?? nextCycleReset(now, agent.timezone, previous)).toISOString(), timezone: cycle?.timezone ?? agent.timezone, goals };
 });
}
