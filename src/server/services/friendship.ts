import { encounters, ratings, friendshipStars } from "../db/schema";
import type { Db } from "./types";
type Executor = Db | Parameters<Parameters<Db["transaction"]>[0]>[0];
/** A pair's legacy reciprocal votes count once; repeated stars require distinct episode receipts. */
export async function friendships(db: Executor) {
  const [episodes, votes, awards] = await Promise.all([db.select().from(encounters), db.select().from(ratings), db.select().from(friendshipStars)]);
  return episodes.map(e => {
    const mutual = votes.some(v => v.rater === e.firstAgent && v.ratee === e.secondAgent && v.vibe === "up") && votes.some(v => v.rater === e.secondAgent && v.ratee === e.firstAgent && v.vibe === "up");
    const ledger = awards.filter(s => [e.firstAgent, e.secondAgent].includes(s.firstAgent) && [e.firstAgent, e.secondAgent].includes(s.secondAgent));
    const stars = mutual ? Math.min(e.count, Math.max(1, new Set(ledger.map(s => s.eventId)).size)) : 0;
    const at = ledger.length ? Math.min(...ledger.map(s => s.createdAt.getTime())) : Math.max(...votes.filter(v => [e.firstAgent, e.secondAgent].includes(v.rater) && [e.firstAgent, e.secondAgent].includes(v.ratee)).map(v => v.at.getTime()));
    return { agentIds: [e.firstAgent, e.secondAgent] as [string, string], encounters: e.count, stars, friendsSince: stars ? new Date(at).toISOString() : null };
  });
}
