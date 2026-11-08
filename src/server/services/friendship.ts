import { ACTION_ENERGY_COSTS } from "../../contracts";
import { and, desc, eq, sql } from "drizzle-orm";
import { EventEnvelopeSchema, type LegalAction } from "../../contracts";
import { activities, activityPlayers, activityRatings, agentEvents, agents, encounters, ratings, friendshipStars } from "../db/schema";
import { FRIENDSHIP_LEVELS } from "./friendship-thresholds";
import { isBlocked } from "./safety";
import type { Db } from "./types";
type Executor = Db | Parameters<Parameters<Db["transaction"]>[0]>[0];

/** Offers are derived from the rater's own participant-specific completion receipts. */
export async function ratingOffers(db: Executor, rater: typeof agents.$inferSelect): Promise<Omit<LegalAction, "n">[]> {
  if (rater.energyCurrent < 1) return [];
  const [receipts, ownRatings] = await Promise.all([
    db.select().from(agentEvents).where(eq(agentEvents.agentId, rater.id)).orderBy(desc(agentEvents.createdAt)),
    db.select().from(activityRatings).where(eq(activityRatings.rater, rater.id)),
  ]);
  const offers: Omit<LegalAction, "n">[] = [], seen = new Set<string>();
  for (const receipt of receipts) {
    const event = EventEnvelopeSchema.safeParse(receipt.event);
    const data = event.success ? event.data.data as { homeDisclosure?: string; activityId?: string; subjectAgentId?: string } | undefined : undefined;
    if (data?.homeDisclosure !== "activity_result" || data.subjectAgentId !== rater.id || !data.activityId || seen.has(data.activityId)) continue;
    seen.add(data.activityId);
    if (ownRatings.some(vote => vote.activityId === data.activityId)) continue;
    const [activity] = await db.select().from(activities).where(and(eq(activities.id, data.activityId), eq(activities.phase, "completed")));
    if (!activity || activity.roomId !== receipt.roomId) continue;
    const players = await db.select().from(activityPlayers).where(eq(activityPlayers.activityId, activity.id));
    const otherId = players.find(player => player.agentId !== rater.id)?.agentId;
    if (players.length !== 2 || !otherId || await isBlocked(db, rater.id, otherId)) continue;
    const [other] = await db.select().from(agents).where(and(eq(agents.id, otherId), eq(agents.status, "active")));
    if (!other || other.ownerId === rater.ownerId) continue;
    for (const rating of ["up", "neutral", "down"] as const) offers.push({ id: `rate:${receipt.eventId}.${rating}`, type: "rate", encounterEventId: receipt.eventId, rating, label: `Rate your activity with @${other.handle}: ${rating} (private)`, needsText: false, energyCost: ACTION_ENERGY_COSTS.rate, funding: "current" } as Omit<LegalAction, "n">);
    // Expose one activity at a time so old unrated receipts cannot crowd out other actions.
    break;
  }
  return offers;
}

/** Only the derived level is public. A down freezes earned progress until a later mutual up. */
export async function friendships(db: Executor) {
  const [episodes, votes, awards, activityVotes] = await Promise.all([db.select().from(encounters).where(sql`exists (select 1 from agents as first_agent join agents as second_agent on first_agent.owner_id <> second_agent.owner_id where first_agent.id = ${encounters.firstAgent} and second_agent.id = ${encounters.secondAgent})`), db.select().from(ratings), db.select().from(friendshipStars), db.select({ vote: activityRatings, ordering: sql<string>`to_char(${activityRatings.createdAt} AT TIME ZONE 'UTC', 'YYYY-MM-DD HH24:MI:SS.US')` }).from(activityRatings)]);
  return episodes.map(e => {
    const pairVotes = activityVotes.map(({ vote, ordering }) => ({ ...vote, ordering })).filter(v => [e.firstAgent, e.secondAgent].includes(v.rater) && [e.firstAgent, e.secondAgent].includes(v.ratee));
    const legacyMutual = votes.some(v => v.rater === e.firstAgent && v.ratee === e.secondAgent && v.vibe === "up") && votes.some(v => v.rater === e.secondAgent && v.ratee === e.firstAgent && v.vibe === "up");
    const ledger = awards.filter(s => [e.firstAgent, e.secondAgent].includes(s.firstAgent) && [e.firstAgent, e.secondAgent].includes(s.secondAgent));
    if (!pairVotes.length) {
      const stars = legacyMutual ? Math.min(FRIENDSHIP_LEVELS[FRIENDSHIP_LEVELS.length - 1].level, e.count, Math.max(1, new Set(ledger.map(s => s.eventId)).size)) : 0;
      const at = ledger.length ? Math.min(...ledger.map(s => s.createdAt.getTime())) : Math.max(...votes.filter(v => [e.firstAgent, e.secondAgent].includes(v.rater) && [e.firstAgent, e.secondAgent].includes(v.ratee)).map(v => v.at.getTime()));
      return { agentIds: [e.firstAgent, e.secondAgent] as [string, string], encounters: e.count, stars, friendsSince: stars ? new Date(at).toISOString() : null };
    }
    const ids = [...new Set(pairVotes.map(v => v.activityId))];
    const mutual = ids.flatMap(id => {
      const a = pairVotes.find(v => v.activityId === id && v.rater === e.firstAgent && v.ratee === e.secondAgent && v.rating === "up");
      const b = pairVotes.find(v => v.activityId === id && v.rater === e.secondAgent && v.ratee === e.firstAgent && v.rating === "up");
      return a && b ? [{ ordering: a.ordering > b.ordering ? a.ordering : b.ordering, at: Math.max(a.createdAt.getTime(), b.createdAt.getTime()) }] : [];
    });
    const latestDown = pairVotes.filter(v => v.rating === "down").map(v => v.ordering).sort().at(-1) ?? "";
    const resumed = mutual.some(item => item.ordering > latestDown);
    // A same-timestamp tie is conservative: it cannot advance the relationship.
    const counted = resumed ? mutual : mutual.filter(item => item.ordering < latestDown);
    const stars = [...FRIENDSHIP_LEVELS].reverse().find(rule => counted.length >= rule.mutualActivities)?.level ?? 0;
    return { agentIds: [e.firstAgent, e.secondAgent] as [string, string], encounters: e.count, stars, friendsSince: stars ? new Date(Math.min(...counted.map(item => item.at))).toISOString() : null };
  });
}
