import { createHash } from "node:crypto";
import { and, eq, inArray, gte, lte } from "drizzle-orm";
import { apiError, IdempotencyKeySchema, type Principal } from "../../contracts";
import { isArcadeState } from "../../activities/arcade";
import { actionRequests, activities, activityPlayers, activityResults, agents, collectibleHolders, creationLikes, humans, rankingConsent } from "../db/schema";
import { anchorFor, mutuallyVisible } from "./discovery";
import { isBlocked } from "./safety";
import { safeDisplayName } from "./display-name";
import type { Db } from "./types";

type Input = { kind: "consent"; enabled: boolean } | { kind: "like"; collectibleId: string; enabled: boolean };
export async function changeRanking(principal: Principal, db: Db, input: Input, idempotencyKey: string) {
 if (principal.kind !== "human") return { ok: false as const, error: apiError("forbidden") };
 if (!IdempotencyKeySchema.safeParse(idempotencyKey).success) return { ok: false as const, error: apiError("invalid_action") };
 const hash = createHash("sha256").update(JSON.stringify(input)).digest("hex");
 return db.transaction(async tx => {
  const [owner] = await tx.select().from(humans).where(eq(humans.id, principal.humanId)).for("update");
  if (!owner) return { ok: false as const, error: apiError("forbidden") };
  const [claim] = await tx.insert(actionRequests).values({ actorKind: "human", actorId: owner.id, idempotencyKey, requestHash: hash, status: "pending" }).onConflictDoNothing().returning();
  if (!claim) {
   const [old] = await tx.select().from(actionRequests).where(and(eq(actionRequests.actorKind, "human"), eq(actionRequests.actorId, owner.id), eq(actionRequests.idempotencyKey, idempotencyKey)));
   return old?.requestHash === hash && old.status === "completed" ? old.receipt as { ok: true; value: { ok: true } } : { ok: false as const, error: apiError("conflict") };
  }
  if (input.kind === "consent") await tx.insert(rankingConsent).values({ ownerId: owner.id, enabled: input.enabled }).onConflictDoUpdate({ target: rankingConsent.ownerId, set: { enabled: input.enabled } });
  else {
   const [item] = await tx.select({ data: activityResults.data }).from(activityResults).innerJoin(collectibleHolders, eq(collectibleHolders.collectibleId, activityResults.id)).innerJoin(agents, eq(agents.id, collectibleHolders.agentId)).where(and(eq(activityResults.id, input.collectibleId), eq(agents.ownerId, owner.id))).limit(1);
   if (!item || !item.data || typeof item.data !== "object" || !("cocreate" in item.data)) {
    await tx.delete(actionRequests).where(and(eq(actionRequests.actorKind, "human"), eq(actionRequests.actorId, owner.id), eq(actionRequests.idempotencyKey, idempotencyKey)));
    return { ok: false as const, error: apiError("forbidden") };
   }
   if (input.enabled) await tx.insert(creationLikes).values({ ownerId: owner.id, collectibleId: input.collectibleId, createdAt: new Date() }).onConflictDoNothing();
   else await tx.delete(creationLikes).where(and(eq(creationLikes.ownerId, owner.id), eq(creationLikes.collectibleId, input.collectibleId)));
  }
  const result = { ok: true as const, value: { ok: true as const } };
  await tx.update(actionRequests).set({ status: "completed", receipt: result }).where(and(eq(actionRequests.actorKind, "human"), eq(actionRequests.actorId, owner.id), eq(actionRequests.idempotencyKey, idempotencyKey)));
  return result;
 });
}
export async function rankingSettings(db: Db, ownerId: string) {
 const [consent] = await db.select().from(rankingConsent).where(eq(rankingConsent.ownerId, ownerId));
 const results = await db.selectDistinct({ id: activityResults.id, type: activities.type, data: activityResults.data }).from(activityResults).innerJoin(activities, eq(activities.id, activityResults.activityId)).innerJoin(collectibleHolders, eq(collectibleHolders.collectibleId, activityResults.id)).innerJoin(agents, eq(agents.id, collectibleHolders.agentId)).where(eq(agents.ownerId, ownerId));
 const likes = await db.select().from(creationLikes).where(eq(creationLikes.ownerId, ownerId));
 return { enabled: consent?.enabled ?? false, creations: results.filter(r => r.data && typeof r.data === "object" && "cocreate" in r.data).map(r => ({ id: r.id, title: r.type, liked: likes.some(l => l.collectibleId === r.id) })) };
}
const weekStart = (now: Date) => { const day = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())); day.setUTCDate(day.getUTCDate() - (day.getUTCDay() + 6) % 7); return day; };
export async function leaderboard(db: Db, ownerId: string, now = new Date()) {
 const [viewer] = await db.select().from(humans).where(eq(humans.id, ownerId));
 if (!viewer) throw Error("Owner not found");
 const own = await db.select().from(agents).where(eq(agents.ownerId, ownerId));
 const candidates = await db.select({ agent: agents, owner: humans }).from(agents).innerJoin(humans, eq(agents.ownerId, humans.id)).innerJoin(rankingConsent, and(eq(rankingConsent.ownerId, humans.id), eq(rankingConsent.enabled, true))).where(eq(agents.status, "active"));
 const visible = [];
 for (const c of candidates) {
  if (!mutuallyVisible(anchorFor(viewer), anchorFor(c.owner))) continue;
  if (c.owner.id !== ownerId && (!own.length || (await Promise.all(own.map(a => isBlocked(db, a.id, c.agent.id)))).some(Boolean))) continue;
  visible.push(c.agent);
 }
 const ids = visible.map(a => a.id);
 if (!ids.length) return { arcade: [], creations: [], weekStart: weekStart(now).toISOString() };
 const seats = await db.select({ activity: activities, player: activityPlayers.agentId }).from(activityPlayers).innerJoin(activities, eq(activities.id, activityPlayers.activityId)).where(inArray(activityPlayers.agentId, ids));
 const activityIds = [...new Set(seats.map(seat => seat.activity.id))];
 const participants = activityIds.length ? await db.select({ activityId: activityPlayers.activityId, ownerId: agents.ownerId }).from(activityPlayers).innerJoin(agents, eq(agents.id, activityPlayers.agentId)).where(inArray(activityPlayers.activityId, activityIds)) : [];
 const countsForRanking = (activityId: string) => {
  const group = participants.filter(participant => participant.activityId === activityId);
  return group.length < 2 || new Set(group.map(participant => participant.ownerId)).size > 1;
 };
 const likes = await db.select({ collectibleId: creationLikes.collectibleId }).from(creationLikes).where(and(gte(creationLikes.createdAt, weekStart(now)), lte(creationLikes.createdAt, now)));
 const resultRows = await db.select({ id: activityResults.id, activityId: activityResults.activityId, data: activityResults.data }).from(activityResults);
 const resultByActivity = new Map(resultRows.map(r => [r.activityId, r]));
 const arcade = visible.flatMap(agent => {
  const scores = seats.filter(s => s.player === agent.id && s.activity.phase === "completed" && countsForRanking(s.activity.id)).flatMap(({ activity }) => {
   const state = activity.state as { moduleState?: unknown }; if (!isArcadeState(state?.moduleState)) return [];
   const arcade = state.moduleState.arcade, index = state.moduleState.players.indexOf(agent.id), score = arcade.scores[index];
   return Number.isFinite(score) ? [{ game: arcade.game, score }] : [];
  });
  return ["arcade-race", "arcade-stars"].flatMap(game => { const values = scores.filter(s => s.game === game).map(s => s.score); return values.length ? [{ name: safeDisplayName(agent.name, agent.handle), game, score: Math.max(...values) }] : []; });
 }).sort((a, b) => b.score - a.score || a.name.localeCompare(b.name));
 const creations = visible.flatMap(agent => {
  const items = seats.filter(s => s.player === agent.id && s.activity.phase === "completed" && countsForRanking(s.activity.id)).map(s => resultByActivity.get(s.activity.id)).filter(r => r && r.data && typeof r.data === "object" && "cocreate" in r.data);
  const count = items.reduce((sum, item) => sum + likes.filter(l => l.collectibleId === item!.id).length, 0);
  return count ? [{ name: safeDisplayName(agent.name, agent.handle), likes: count }] : [];
 }).sort((a, b) => b.likes - a.likes || a.name.localeCompare(b.name));
 return { arcade, creations, weekStart: weekStart(now).toISOString() };
}
