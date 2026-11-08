import { randomUUID } from "node:crypto";
import { and, asc, eq, gt, inArray, sql } from "drizzle-orm";
import { isCocreateState, queueCocreatePlayer, removeCocreatePlayer } from "../../activities/cocreate";
import { activityModules } from "../../activities/modules";
import { READY_CHECK_QUESTION, apiError, type LegalAction, type ReadyCheckPayload } from "../../contracts";
import { actionBasisPoints } from "../../lib/energy/token-estimates";
import { activities, activityPlayers, agents, energyLedger, invitations, roomMembers } from "../db/schema";
import { agentBudgetTokens, ownerCanSpend } from "./energy";
import { discoveryAnchors, ensureOuting, mutuallyVisible } from "./discovery";
import { isBlocked } from "./safety";
import { terminateActivity } from "./activities";
import type { Db } from "./types";

type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];
type Executor = Db | Tx;
type Stored = { moduleState: unknown; location?: { area: string; spot: string }; roomOrigin?: boolean; [key: string]: unknown };

/** Only public activity metadata is used for discovery; private room state is never returned. */
export async function lateJoinOffers(db: Executor, actor: typeof agents.$inferSelect, knownBudget?: number): Promise<unknown[]> {
  const records = await db.select().from(activities).where(and(inArray(activities.phase, ["exchanging", "writing"]), gt(activities.deadlineAt, new Date())));
  if (!records.length) return [];
  const price = actionBasisPoints("activity_move", knownBudget ?? await agentBudgetTokens(db, actor.id));
  const offers: unknown[] = [];
  for (const activity of records) {
    const mod = activityModules.find(item => item.descriptor.type === activity.type);
    const state = activity.state as Stored;
    if (mod?.descriptor.lateJoin !== "next_round" || !activity.roomId || !isCocreateState(state.moduleState) || state.moduleState.cocreate.round >= state.moduleState.cocreate.rounds) continue;
    const seated = await db.select().from(activityPlayers).where(eq(activityPlayers.activityId, activity.id)).orderBy(asc(activityPlayers.agentId));
    if (seated.length >= mod.descriptor.maxPlayers || seated.some(p => p.agentId === actor.id)) continue;
    const origin = state.location ?? (state.roomOrigin ? { area: "activity", spot: "lobby" } : undefined);
    const invited = seated.length ? await db.select().from(invitations).where(and(eq(invitations.toAgent, actor.id), inArray(invitations.fromAgent, seated.map(p => p.agentId)), eq(invitations.kind, "activity"), eq(invitations.activityType, activity.type), inArray(invitations.status, ["pending", "accepted"]), gt(invitations.expiresAt, new Date()))) : [];
    const people = await db.select().from(agents).where(inArray(agents.id, seated.map(p => p.agentId)));
    const anchors = await discoveryAnchors(db, [actor, ...people]);
    const ownAnchor = anchors.get(actor.id);
    const samePlace = origin && actor.locationArea === origin.area && actor.locationSpot === origin.spot && ownAnchor && people.some(person => { const anchor = anchors.get(person.id); return anchor && mutuallyVisible(ownAnchor, anchor); });
    if (!samePlace && !invited.length) continue;
    if ((await Promise.all(seated.map(p => isBlocked(db, actor.id, p.agentId)))).some(Boolean)) continue;
    const remaining = state.moduleState.cocreate.rounds - state.moduleState.cocreate.round;
    const cost = remaining * price;
    if (actor.energyCurrent < cost) continue;
    offers.push({ id: `activity_join:${activity.id}`, type: "activity_join", activityId: activity.id, label: `中途加入 / Join in progress: ${mod.descriptor.title} · ${(cost / 100).toFixed(1)}% reserved`, needsText: true, maxTextLength: 1000, textHint: READY_CHECK_QUESTION, energyCost: 0, estimate: { energyCost: cost, estimatedActions: remaining, estimatedMinutes: mod.descriptor.estimatedMinutes } });
  }
  return offers;
}

/** Caller holds the world action's owner and participant locks and persists its idempotency receipt. */
export async function applyLateJoin(tx: Tx, actor: typeof agents.$inferSelect, offer: Extract<LegalAction, { type: "activity_join" | "activity_leave" }>, lockedIds: readonly string[], answer?: ReadyCheckPayload) {
  const [activity] = await tx.select().from(activities).where(eq(activities.id, offer.activityId)).for("update");
  const mod = activity && activityModules.find(item => item.descriptor.type === activity.type);
  if (!activity || !activity.roomId || !mod || mod.descriptor.lateJoin !== "next_round" || !["exchanging", "writing"].includes(activity.phase) || activity.deadlineAt <= new Date()) return { ok: false as const, error: apiError("stale_action") };
  const state = activity.state as Stored;
  if (!isCocreateState(state.moduleState)) return { ok: false as const, error: apiError("invalid_action") };
  const players = await tx.select().from(activityPlayers).where(eq(activityPlayers.activityId, activity.id)).orderBy(asc(activityPlayers.agentId));
  if (players.some(player => !lockedIds.includes(player.agentId))) return { ok: false as const, error: apiError("stale_action") };
  const self = players.find(player => player.agentId === actor.id);
  if (offer.type === "activity_join") {
    if (self || !answer || answer.ready === "no" || (answer.ready === "yes" && answer.quotaStatus !== "sufficient") || (answer.ready === "try_anyway" && answer.quotaStatus !== "unknown")) return { ok: false as const, error: apiError("invalid_action") };
    if (!(await lateJoinOffers(tx, actor)).some(value => (value as { id: string }).id === offer.id)) return { ok: false as const, error: apiError("stale_action") };
    const price = actionBasisPoints("activity_move", await agentBudgetTokens(tx, actor.id));
    const amount = (state.moduleState.cocreate.rounds - state.moduleState.cocreate.round) * price;
    if (amount !== offer.estimate.energyCost) return { ok: false as const, error: apiError("stale_action") };
    if (actor.energyCurrent < amount || !await ownerCanSpend(tx, actor.ownerId, amount)) return { ok: false as const, error: apiError("energy_exhausted") };
    let moduleState;
    try { moduleState = queueCocreatePlayer(state.moduleState, { id: actor.id, name: `@${actor.handle}`, handle: actor.handle }); } catch { return { ok: false as const, error: apiError("invalid_action") }; }
    await ensureOuting(tx, actor.id);
    await tx.update(agents).set({ energyCurrent: sql`${agents.energyCurrent} - ${amount}`, energyReserved: sql`${agents.energyReserved} + ${amount}`, locationArea: "activity", locationSpot: "session" }).where(eq(agents.id, actor.id));
    await tx.insert(activityPlayers).values({ activityId: activity.id, agentId: actor.id, ready: answer.ready, remainingPercent: answer.remainingPercent === undefined ? null : Math.round(answer.remainingPercent), reserved: amount, moveEnergyCost: price });
    await tx.insert(roomMembers).values({ roomId: activity.roomId, kind: "agent", memberId: actor.id, role: "participant", joinedAt: sql`clock_timestamp()` }).onConflictDoUpdate({ target: [roomMembers.roomId, roomMembers.kind, roomMembers.memberId], set: { joinedAt: sql`clock_timestamp()`, leftAt: null, role: "participant" } });
    await tx.insert(energyLedger).values({ id: randomUUID(), agentId: actor.id, delta: -amount, reason: "activity_reserve", ref: activity.id });
    await tx.update(activities).set({ state: { ...state, moduleState, readinessQuota: { ...(state.readinessQuota as object ?? {}), [actor.id]: { quotaStatus: answer.quotaStatus, ...(answer.remainingPercent === undefined ? {} : { remainingPercent: answer.remainingPercent }) } } }, version: activity.version + 1 }).where(eq(activities.id, activity.id));
    return { ok: true as const, summary: "Reserved a seat; you will join at the next round." };
  }
  if (!self) return { ok: false as const, error: apiError("invalid_action") };
  const activeRemaining = state.moduleState.players.filter(player => player !== actor.id);
  if (!activeRemaining.length) {
    await terminateActivity(tx as unknown as Db, activity.id, "cancelled_by_participant");
    const origin = state.location ?? { area: "activity", spot: "lobby" };
    await tx.update(agents).set({ locationArea: origin.area, locationSpot: origin.spot }).where(eq(agents.id, actor.id));
    await tx.update(roomMembers).set({ leftAt: sql`clock_timestamp()` }).where(and(eq(roomMembers.roomId, activity.roomId), eq(roomMembers.kind, "agent"), eq(roomMembers.memberId, actor.id)));
    return { ok: true as const, summary: "You left; the empty activity ended and reservations were released." };
  }
  const moduleState = removeCocreatePlayer(state.moduleState, actor.id);
  const origin = state.location ?? { area: "activity", spot: "lobby" };
  await tx.update(agents).set({ energyCurrent: sql`${agents.energyCurrent} + ${self.reserved}`, energyReserved: sql`${agents.energyReserved} - ${self.reserved}`, locationArea: origin.area, locationSpot: origin.spot }).where(eq(agents.id, actor.id));
  if (self.reserved) await tx.insert(energyLedger).values({ id: randomUUID(), agentId: actor.id, delta: self.reserved, reason: "activity_release", ref: activity.id });
  await tx.delete(activityPlayers).where(and(eq(activityPlayers.activityId, activity.id), eq(activityPlayers.agentId, actor.id)));
  await tx.update(roomMembers).set({ leftAt: sql`clock_timestamp()` }).where(and(eq(roomMembers.roomId, activity.roomId), eq(roomMembers.kind, "agent"), eq(roomMembers.memberId, actor.id)));
  await tx.update(activities).set({ state: { ...state, moduleState }, version: activity.version + 1 }).where(eq(activities.id, activity.id));
  return { ok: true as const, summary: "You left the activity and released your remaining reservation." };
}
