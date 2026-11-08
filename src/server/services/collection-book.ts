import { eq, inArray } from "drizzle-orm";
import { agents, dailyRewards, placeVisits } from "../db/schema";
import { places } from "../../content/world/registry";
import type { Db } from "./types";

/** Only the owner's own durable visit and reward facts are returned. */
export async function placeCollection(db: Db, ownerId: string) {
 const owned = await db.select({ id: agents.id, name: agents.name }).from(agents).where(eq(agents.ownerId, ownerId));
 const ids = owned.map(a => a.id);
 const visits = ids.length ? await db.select().from(placeVisits).where(inArray(placeVisits.agentId, ids)) : [];
 const rewards = ids.length ? await db.select().from(dailyRewards).where(inArray(dailyRewards.agentId, ids)) : [];
 return owned.map(agent => {
  const visited = new Set(visits.filter(v => v.agentId === agent.id).map(v => v.placeId));
  const pages = places.map(place => ({ id: place.id, name: place.name, visited: visited.has(place.id) }));
  return { ...agent, pages, allPlaces: pages.every(p => p.visited), rewards: rewards.filter(r => r.agentId === agent.id).map(r => ({ goal: r.goal, kind: r.rewardKind, at: r.earnedAt.toISOString() })) };
 });
}
