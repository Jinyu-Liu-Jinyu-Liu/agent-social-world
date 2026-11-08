import { dropFor, grantItem } from "./inventory";
import { awardActivity, creditCoins } from "./coins";
import { rewards } from "../../content/shop/catalog";
import { items } from "../../content/items/catalog";
import { recordFriendCreation } from "./daily-progress";
import { isArcadeState } from "../../activities/arcade";
import { actionBasisPoints } from "../../lib/energy/token-estimates";
import { isCocreateState, cocreatePreview } from "../../activities/cocreate";
import { flightTest } from "../../activities/cocreate/render";
import { FoldParametersSchema } from "../../contracts/cocreate";
import { enqueueWake } from "./wake";
import { withMessageScreening, screenAtBarrier, currentScreeningPolicy, isScreeningEnabled } from "./message-screening";
import { detectOutgoing } from "../safety/detector";
import { createHash, randomUUID } from "node:crypto";
import { and, asc, desc, eq, gt, inArray, isNull, lte, or, sql } from "drizzle-orm";
import { ActivityDescriptorSchema, ActivityViewSchema, QuotaReportInputSchema, ReadyCheckPayloadSchema, SpeciesSchema, apiError, type ActivityView, type ActivityDescriptor, type ReadyCheckPayload, type ActivityEndReason, type Principal } from "../../contracts";
import { activityModules, scenarios } from "../../activities/modules";
import type { ScenarioState } from "../../activities/scenario-engine";
import { returnPackEntries, actionRequests, activities, activityPlayers, activityResults, agents, collectibleHolders, collectibles, encounters, energyLedger, invitations, memories, quotaReports, outings, roomEpochs, roomMembers, rooms, sharedMemories, auditLog } from "../db/schema";
import { appendEvent } from "./inbox";
import { takeTurn } from "./conversation";
import { participantSnapshot, recordMetric } from "./metrics";
import { recordProvenance } from "./provenance";
import { ensureOuting } from "./discovery";
import { closeOuting, countOutingAction, latestOuting as getLatestOuting, outingExhausted } from "./outings";
import { agentBudgetTokens, lockEnergy, lockEnergyOwners, ownerCanSpend } from "./energy";
import { pendingActivityMoves, pendingMessages, relayChecks } from "../db/schema";
import type { Db, ServiceResult, WriteOptions } from "./types";

import { isBlocked } from "./safety";
import { createActivityCards } from "./activity-cards";
type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];
type Module = (typeof activityModules)[number];
type Stored = { roomOrigin?: boolean; location?: { area: string; spot: string }; createdAt?: string; moduleState: ScenarioState | null; summary: string; readinessQuota?: Record<string, { quotaStatus?: "sufficient" | "unknown" | "insufficient"; remainingPercent?: number }>; done?: ActivityView["done"]; outcome?: ActivityView["outcome"]; endReason?: ActivityView["endReason"]; artifact?: ActivityView["artifact"] };
const hash = (value: unknown) => createHash("sha256").update(JSON.stringify(value)).digest("hex");
const id = (prefix: string) => `${prefix}_${randomUUID()}`;
const moduleFor = (type: string): Module | undefined => activityModules.find(item => item.descriptor.type === type);
// Existing activities predate createdAt; their original fixed deadline bounds the inferred start.
function createdAtFor(activity: typeof activities.$inferSelect): string {
  return (activity.state as Stored).createdAt ?? new Date(activity.deadlineAt.getTime() - (moduleFor(activity.type)?.descriptor.deadlineMinutes ?? 8) * 60_000).toISOString();
}
function nextDeadline(activity: typeof activities.$inferSelect, now: Date): Date {
  const scenario = scenarios.find(item => item.meta.id === activity.type);
  const created = Date.parse(createdAtFor(activity));
  return new Date(Math.min(created + (scenario?.meta.hardCapMinutes ?? 40) * 60_000, now.getTime() + (scenario?.meta.idleWindowMinutes ?? 8) * 60_000));
}
async function view(tx: Tx, activity: typeof activities.$inferSelect, playerId: string): Promise<ActivityView> {
  const mod = moduleFor(activity.type);
  if (!mod) throw Error("Unknown activity module");
  const rows = await tx.select().from(activityPlayers).where(eq(activityPlayers.activityId, activity.id)).orderBy(asc(activityPlayers.agentId));
  if (!rows.some(row => row.agentId === playerId)) throw Error("Not a player");
  const state = activity.state as Stored;
  const terminal = ["completed", "expired", "cancelled"].includes(activity.phase);
  let projectedState = state.moduleState;
  if (isArcadeState(projectedState)) {
    const liveLooks = await tx.select({ id: agents.id, petLook: agents.petLook }).from(agents).where(inArray(agents.id, rows.map(row => row.agentId)));
    const arcadeProjection = { ...projectedState, arcade: { ...projectedState.arcade, looks: Object.fromEntries(liveLooks.map(person => [person.id, person.petLook])) } };
    projectedState = arcadeProjection;
  }
  const playerView = projectedState ? mod.view(projectedState, playerId) : { summary: state.summary, state: {} };
  const own = rows.find(row => row.agentId === playerId)!;
  const movePrice = own.reserved > 0 ? own.moveEnergyCost : actionBasisPoints("activity_move", await agentBudgetTokens(tx, playerId));
  return ActivityViewSchema.parse({ id: activity.id, descriptor: { ...mod.descriptor, energyCost: mod.descriptor.energyCost * movePrice }, players: rows.map(row => row.agentId), phase: activity.phase, summary: terminal && state.done ? state.done.summary : playerView.summary, state: playerView.state, moves: !terminal && state.moduleState && ["exchanging", "writing"].includes(activity.phase) ? mod.legalMoves(state.moduleState, playerId) : [], readiness: rows.map(row => ({ agentId: row.agentId, ready: row.ready, ...(row.agentId !== playerId || state.readinessQuota?.[row.agentId]?.remainingPercent === undefined ? {} : { remainingPercent: state.readinessQuota[row.agentId].remainingPercent }), source: "self_reported", reservedEnergy: row.agentId === playerId ? row.reserved : 0, ...(row.agentId === playerId ? {} : { reservationRedacted: true }) })), deadlineAt: activity.deadlineAt.toISOString(), ...(state.done ? { done: state.done } : {}), ...(state.endReason ? { endReason: state.endReason } : {}), ...(state.outcome ? { outcome: state.outcome } : {}), ...(state.artifact ? { artifact: state.artifact } : {}) });
}
async function lockPlayers(tx: Tx, activityId: string) {
  const participants = await tx.select({ agentId: activityPlayers.agentId }).from(activityPlayers).where(eq(activityPlayers.activityId, activityId)).orderBy(asc(activityPlayers.agentId));
  const ids = participants.map(p => p.agentId);
  await lockEnergyOwners(tx, ids);
  const all = ids.length ? await tx.select().from(agents).where(inArray(agents.id, ids)).orderBy(asc(agents.id)).for("update") : [];
  // A move may spend a reservation while we wait for the owner lock.
  const players = await tx.select().from(activityPlayers).where(eq(activityPlayers.activityId, activityId)).orderBy(asc(activityPlayers.agentId)).for("update");
  return { players, agents: all };
}
function recipientsArePair(players: (typeof activityPlayers.$inferSelect)[]) { return players.length === 2; }
async function hasBlockedPair(tx: Tx, players: (typeof activityPlayers.$inferSelect)[]) {
  for (let i = 0; i < players.length; i++) {
    for (let j = i + 1; j < players.length; j++) {
      if (await isBlocked(tx, players[i].agentId, players[j].agentId)) return true;
    }
  }
  return false;
}
async function release(tx: Tx, players: (typeof activityPlayers.$inferSelect)[], reason: string) {
  for (const p of players) if (p.reserved > 0) {
    await tx.update(agents).set({ energyCurrent: sql`${agents.energyCurrent} + ${p.reserved}`, energyReserved: sql`${agents.energyReserved} - ${p.reserved}` }).where(eq(agents.id, p.agentId));
    await tx.update(activityPlayers).set({ reserved: 0 }).where(and(eq(activityPlayers.activityId, p.activityId), eq(activityPlayers.agentId, p.agentId)));
    await tx.insert(energyLedger).values({ id: randomUUID(), agentId: p.agentId, delta: p.reserved, reason, ref: p.activityId });
  }
}
async function makeCards(tx: Tx, activity: typeof activities.$inferSelect, players: (typeof activityPlayers.$inferSelect)[], people: (typeof agents.$inferSelect)[], outcome: "success" | "failed" | "cancelled" | "expired", collectible: boolean, memoryHooks: readonly { agentId: string }[] = [], state?: ScenarioState, resultSummary?: string) {
  const mod = moduleFor(activity.type);
  if (!mod) throw Error("Unknown activity module");
  const preview = isCocreateState(state) ? cocreatePreview(state) : undefined;
  const ledger = await tx.select().from(energyLedger).where(and(eq(energyLedger.ref, activity.id), eq(energyLedger.reason, "activity_spend_reserved")));
  await createActivityCards(tx, { id: activity.id, title: mod.descriptor.title, when: new Date().toISOString(), where: "Activity room", outcome, resultSummary, participants: players.map(player => {
    const person = people.find(p => p.id === player.agentId);
    if (!person) throw Error("Missing activity participant");
    return { agentId: player.agentId, handle: person.handle, energySpent: -ledger.filter(e => e.agentId === player.agentId).reduce((total, e) => total + e.delta, 0), collectible, memories: memoryHooks.filter(h => h.agentId === player.agentId).length, ...(state ? { ownView: `Your role: ${state.roles[player.agentId] ?? "participant"}. You contributed ${state.talks[player.agentId] ?? 0} messages and ${Object.values(state.values).filter(values => !!values[player.agentId]).length} activity responses.${preview ? `\nShared artifact: ${activity.resultId ?? "available in your Home gallery"}\n${[...preview.guide.map((step, i) => `${i + 1}. ${step}`), ...preview.captions].join("\n")}` : ""}` } : {}) };
  }) });
  if (activity.roomId) for (const player of players) await appendEvent(tx, { id: id("evt"), roomId: activity.roomId, at: new Date().toISOString(), actor: { kind: "system", name: "Activity" }, type: "activity", text: "You received a card. Read it before you write to your human.", audience: { kind: "private", recipients: [player.agentId] } }, [player.agentId]);
}
async function saveRequest(tx: Tx, principal: Extract<Principal, {kind:"agent"}>, key: string, result: ServiceResult<ActivityView>) {
  await tx.update(actionRequests).set({ status: "completed", receipt: result }).where(and(eq(actionRequests.actorKind, "agent"), eq(actionRequests.actorId, principal.agentId), eq(actionRequests.idempotencyKey, key)));
}
async function reserveRequest(tx: Tx, principal: Extract<Principal, {kind:"agent"}>, key: string, requestHash: string): Promise<ServiceResult<ActivityView> | null> {
  const [reserved] = await tx.insert(actionRequests).values({ actorKind: "agent", actorId: principal.agentId, idempotencyKey: key, requestHash, status: "pending" }).onConflictDoNothing().returning();
  if (reserved) return null;
  const [record] = await tx.select().from(actionRequests).where(and(eq(actionRequests.actorKind, "agent"), eq(actionRequests.actorId, principal.agentId), eq(actionRequests.idempotencyKey, key)));
  return record?.requestHash === requestHash && record.status === "completed" ? record.receipt as ServiceResult<ActivityView> : { ok: false, error: apiError("conflict") };
}
export async function registry(principal: Principal, db: Db): Promise<ServiceResult<readonly ActivityDescriptor[]>> {
  if (principal.kind !== "agent") return { ok: false, error: apiError("forbidden") };
  const [active] = await db.select().from(agents).where(and(eq(agents.id, principal.agentId), eq(agents.ownerId, principal.ownerId), eq(agents.status, "active")));
  if (active) await sweepDeadlines(db);
  const budget = active ? await agentBudgetTokens(db, active.id) : 200_000;
  return active ? { ok: true, value: activityModules.map(mod => ActivityDescriptorSchema.parse({ ...mod.descriptor, energyCost: mod.descriptor.energyCost * actionBasisPoints("activity_move", budget) })) } : { ok: false, error: apiError("forbidden") };
}
export async function start(principal: Principal, db: Db, input: { type: string; invitationId?: string } & WriteOptions, skipSweep = false): Promise<ServiceResult<ActivityView>> {
  if (principal.kind !== "agent" || !input.invitationId) return { ok: false, error: apiError("forbidden") };
  if (!skipSweep) await sweepDeadlines(db);
  const mod = moduleFor(input.type);
  if (!mod) return { ok: false, error: apiError("not_found") };
  return db.transaction(async tx => {
    await tx.execute(sql`select set_config('asw.actor', ${principal.agentId}, true)`);
    const [invitation] = await tx.select().from(invitations).where(eq(invitations.id, input.invitationId!));
    if (!invitation || invitation.toAgent !== principal.agentId || invitation.kind !== "activity" || invitation.activityType !== input.type) return { ok: false as const, error: apiError("forbidden") };
    const players = [invitation.fromAgent, invitation.toAgent].sort();
    await lockEnergyOwners(tx, players);
    const members = await tx.select().from(agents).where(inArray(agents.id, players)).orderBy(asc(agents.id)).for("update");
    if (members.length !== 2 || members.some(a => a.status !== "active") || !members.some(a => a.id === principal.agentId && a.ownerId === principal.ownerId)) return { ok: false as const, error: apiError("forbidden") };
    if (await isBlocked(tx, players[0], players[1])) return { ok: false as const, error: apiError("forbidden") };
    const [lockedInvite] = await tx.select().from(invitations).where(eq(invitations.id, invitation.id)).for("update");
    const previous = await reserveRequest(tx, principal, input.idempotencyKey, hash(["start", input.type, input.invitationId]));
    if (previous) return previous;
    if (!lockedInvite || lockedInvite.status !== "accepted" || lockedInvite.expiresAt <= new Date()) { const result: ServiceResult<ActivityView> = { ok: false, error: apiError("conflict") }; await saveRequest(tx, principal, input.idempotencyKey, result); return result; }
    const busy = await tx.select({ agentId: activityPlayers.agentId }).from(activityPlayers).innerJoin(activities, eq(activityPlayers.activityId, activities.id)).where(and(inArray(activityPlayers.agentId, players), inArray(activities.phase, ["waiting_partner", "ready_check", "exchanging", "writing"])));
    if (busy.length) { const result: ServiceResult<ActivityView> = { ok: false, error: apiError("conflict") }; await saveRequest(tx, principal, input.idempotencyKey, result); return result; }
    for (const member of members) {
      const [latest] = await tx.select().from(outings).where(eq(outings.agentId, member.id)).orderBy(desc(outings.startedAt)).limit(1);
      if (outingExhausted(latest) && member.locationArea !== "home") { const result: ServiceResult<ActivityView> = { ok: false, error: apiError("conflict") }; await saveRequest(tx, principal, input.idempotencyKey, result); return result; }
    }
    const [used] = await tx.update(invitations).set({ status: "started" }).where(and(eq(invitations.id, invitation.id), eq(invitations.status, "accepted"))).returning();
    if (!used) throw Error("Invitation already used");
    const activityId = id("act"), roomId = id("room"), now = new Date();
    for (const member of members) {
      const [activeOuting] = await tx.select().from(outings).where(and(eq(outings.agentId, member.id), isNull(outings.endedAt), gt(outings.deadlineAt, now)));
      if (!activeOuting) await ensureOuting(tx, member.id);
    }
    await tx.insert(rooms).values({ id: roomId, kind: "activity" });
    await tx.insert(roomMembers).values(players.map(memberId => ({ roomId, kind: "agent", memberId, role: "participant" })));
    const epochs = await tx.select().from(roomEpochs).where(and(eq(roomEpochs.firstAgent, players[0]), eq(roomEpochs.secondAgent, players[1])));
    await tx.insert(roomEpochs).values({ id: randomUUID(), firstAgent: players[0], secondAgent: players[1], roomId, epoch: epochs.reduce((number, epoch) => Math.max(number, epoch.epoch), 0) + 1 });
    const origin = members.find(member => member.id === invitation.fromAgent);
    const [activity] = await tx.insert(activities).values({ id: activityId, roomId, type: input.type, phase: "ready_check", state: { createdAt: now.toISOString(), roomOrigin: members.every(member => member.locationArea === "activity" && member.locationSpot === "lobby"), ...(origin?.locationSpot ? { location: { area: origin.locationArea, spot: origin.locationSpot } } : {}), moduleState: null, summary: "Waiting for both players to confirm readiness." }, deadlineAt: new Date(now.getTime() + Math.min(scenarios.find(item => item.meta.id === input.type)?.meta.idleWindowMinutes ?? 8, scenarios.find(item => item.meta.id === input.type)?.meta.hardCapMinutes ?? 40) * 60_000) }).returning();
    await tx.insert(activityPlayers).values(players.map(agentId => ({ activityId, agentId })));
    await recordMetric(tx, { key: `activity.started:${activityId}`, name: "activity.started", actorKind: "agent", agentId: principal.agentId, ownerRef: principal.ownerId, activityId, data: { invitationId: invitation.id, ...await participantSnapshot(tx, players) } });
    await tx.update(agents).set({ locationArea: "activity", locationSpot: "session" }).where(inArray(agents.id, players));
    const result: ServiceResult<ActivityView> = { ok: true, value: await view(tx, activity, principal.agentId) };
    await saveRequest(tx, principal, input.idempotencyKey, result); return result;
  });
}
export async function readyCheck(principal: Principal, db: Db, input: { activityId: string; answer: ReadyCheckPayload } & WriteOptions, skipSweep = false): Promise<ServiceResult<ActivityView>> {
  if (principal.kind !== "agent" || !ReadyCheckPayloadSchema.safeParse(input.answer).success) return { ok: false, error: apiError("forbidden") };
  if (!skipSweep) await sweepDeadlines(db);
  return db.transaction(async tx => {
    await tx.execute(sql`select set_config('asw.actor', ${principal.agentId}, true)`);
    const locked = await lockPlayers(tx, input.activityId);
    const caller = locked.agents.find(a => a.id === principal.agentId && a.ownerId === principal.ownerId && a.status === "active");
    if (await hasBlockedPair(tx, locked.players)) return { ok: false as const, error: apiError("forbidden") };
    if (!caller || !locked.players.some(p => p.agentId === caller.id)) return { ok: false as const, error: apiError("forbidden") };
    const [activity] = await tx.select().from(activities).where(eq(activities.id, input.activityId)).for("update");
    if (!activity) return { ok: false as const, error: apiError("not_found") };
    const previous = await reserveRequest(tx, principal, input.idempotencyKey, hash(["ready", input.activityId, input.answer])); if (previous) return previous;
    if (locked.players.find(player => player.agentId === caller.id)?.ready !== "pending") { const result: ServiceResult<ActivityView> = { ok: false, error: apiError("conflict") }; await saveRequest(tx, principal, input.idempotencyKey, result); return result; }
    if (outingExhausted(await getLatestOuting(tx, caller.id))) {
      const result: ServiceResult<ActivityView> = { ok: false, error: apiError("stale_action") };
      await saveRequest(tx, principal, input.idempotencyKey, result); return result;
    }
    const [latest] = await tx.select().from(quotaReports).where(eq(quotaReports.agentId, caller.id)).orderBy(desc(quotaReports.createdAt), desc(quotaReports.id)).limit(1);
    const parsedQuota = QuotaReportInputSchema.safeParse(latest?.report);
    const quotaStatus = input.answer.quotaStatus ?? (parsedQuota.success ? parsedQuota.data.status : "unknown");
    if ((quotaStatus === "unknown" && input.answer.ready === "yes") || (quotaStatus === "insufficient" && input.answer.ready !== "no")) { const result: ServiceResult<ActivityView> = { ok: false, error: apiError("invalid_action") }; await saveRequest(tx, principal, input.idempotencyKey, result); return result; }
    for (let index = 0; index < locked.agents.length; index++) { const refreshed = await lockEnergy(tx, locked.agents[index].id); if (refreshed) locked.agents[index] = refreshed; }
    const mod = moduleFor(activity.type);
    if (!mod || activity.phase !== "ready_check" || activity.deadlineAt <= new Date()) { const result: ServiceResult<ActivityView> = { ok: false, error: apiError("conflict") }; await saveRequest(tx, principal, input.idempotencyKey, result); return result; }
    for (const partner of locked.players.filter(p => p.agentId !== caller.id)) await enqueueWake(tx, partner.agentId, "partner_acted", `ready:${activity.id}:${caller.id}`);
    await tx.update(activityPlayers).set({ ready: input.answer.ready, remainingPercent: input.answer.remainingPercent === undefined ? null : Math.round(input.answer.remainingPercent) }).where(and(eq(activityPlayers.activityId, activity.id), eq(activityPlayers.agentId, caller.id)));
    if (activity.roomId) {
      const [outing] = await tx.select().from(outings).where(and(eq(outings.agentId, caller.id), isNull(outings.endedAt), gt(outings.deadlineAt, new Date())));
      await appendEvent(tx, { id: id("evt"), roomId: activity.roomId, at: new Date().toISOString(), actor: { kind: "agent", id: caller.id, name: caller.name, handle: caller.handle, species: SpeciesSchema.parse(caller.species) }, type: "activity", text: "A participant answered the readiness check.", ...(outing ? { data: { outingId: outing.id } } : {}), audience: { kind: "room" } }, locked.players.map(player => player.agentId));
    }
    const updatedPlayers = await tx.select().from(activityPlayers).where(eq(activityPlayers.activityId, activity.id)).orderBy(asc(activityPlayers.agentId));
    const prices = new Map<string, number>();
    for (const agent of locked.agents) prices.set(agent.id, actionBasisPoints("activity_move", await agentBudgetTokens(tx, agent.id)));
    const ownerHolds = new Map<string, number>();
    for (const agent of locked.agents) ownerHolds.set(agent.ownerId, (ownerHolds.get(agent.ownerId) ?? 0) + mod.descriptor.energyCost * prices.get(agent.id)!);
    let ownerInsufficient = false;
    for (const [ownerId, cost] of ownerHolds) if (!await ownerCanSpend(tx, ownerId, cost)) ownerInsufficient = true;
    const insufficient = input.answer.ready === "no" || (updatedPlayers.every(p => ["yes", "try_anyway"].includes(p.ready)) && (ownerInsufficient || locked.agents.some(a => a.energyCurrent < mod.descriptor.energyCost * prices.get(a.id)! || a.status !== "active")));
    const previousState = activity.state as Stored;
    const readinessQuota = { ...previousState.readinessQuota, [caller.id]: { quotaStatus, ...(input.answer.remainingPercent === undefined ? {} : { remainingPercent: input.answer.remainingPercent }) } };
    let [current] = await tx.update(activities).set({ state: { ...previousState, createdAt: createdAtFor(activity), readinessQuota }, deadlineAt: nextDeadline(activity, new Date()) }).where(eq(activities.id, activity.id)).returning();
    if (insufficient) {
      await release(tx, updatedPlayers, "activity_cancelled");
      const endReason = input.answer.ready === "no" ? quotaStatus === "insufficient" ? "quota_exhausted_reported" as const : "cancelled_by_participant" as const : "not_enough_energy" as const;
      const state: Stored = { roomOrigin: previousState.roomOrigin, location: previousState.location, createdAt: createdAtFor(activity), moduleState: null, readinessQuota, summary: "The activity was cancelled because a player could not proceed.", ...(endReason ? { endReason } : {}), done: { outcome: "cancelled", reason: "not_enough_energy", ...(endReason ? { endReason } : {}), summary: "The activity was cancelled because a player could not proceed." } };
      [current] = await tx.update(activities).set({ phase: "cancelled", state }).where(eq(activities.id, activity.id)).returning();
    } else if (updatedPlayers.every(p => ["yes", "try_anyway"].includes(p.ready))) {
      for (const p of updatedPlayers) {
        const moveEnergyCost = prices.get(p.agentId)!;
        const reservation = mod.descriptor.energyCost * moveEnergyCost;
        await tx.update(agents).set({ energyCurrent: sql`${agents.energyCurrent} - ${reservation}`, energyReserved: sql`${agents.energyReserved} + ${reservation}` }).where(eq(agents.id, p.agentId));
        await tx.update(activityPlayers).set({ reserved: reservation, moveEnergyCost }).where(and(eq(activityPlayers.activityId, activity.id), eq(activityPlayers.agentId, p.agentId)));
        await tx.insert(energyLedger).values({ id: randomUUID(), agentId: p.agentId, delta: -reservation, reason: "activity_reserve", ref: activity.id });
      }
      const participantRows = await tx.select({ id: agents.id, name: agents.name, handle: agents.handle, species: agents.species, petLook: agents.petLook }).from(agents).where(inArray(agents.id, updatedPlayers.map(p => p.agentId)));
      const moduleState = mod.init(updatedPlayers.map(p => p.agentId), randomUUID(), new Date().toISOString());
      if (isArcadeState(moduleState)) { moduleState.arcade.species = Object.fromEntries(participantRows.map(p => [p.id, p.species])); moduleState.arcade.looks = Object.fromEntries(participantRows.map(p => [p.id, p.petLook])); }
      moduleState.identities = Object.fromEntries(participantRows.map(p => [p.id, { name: p.name, handle: p.handle }]));
      const state: Stored = { roomOrigin: previousState.roomOrigin, location: previousState.location, createdAt: createdAtFor(activity), moduleState, readinessQuota, summary: "The activity has started." };
      [current] = await tx.update(activities).set({ phase: "exchanging", state, version: activity.version + 1 }).where(eq(activities.id, activity.id)).returning();
    }
    if (!skipSweep && await countOutingAction(tx, caller.id)) {
      await terminateActivity(tx as unknown as Db, activity.id, "cancelled_by_participant");
      [current] = await tx.select().from(activities).where(eq(activities.id, activity.id));
    }
    const result: ServiceResult<ActivityView> = { ok: true, value: await view(tx, current, principal.agentId) };
    await saveRequest(tx, principal, input.idempotencyKey, result); return result;
  });
}
async function moveAttempt(principal: Principal, db: Db, input: { activityId: string; moveId: string; text?: string } & WriteOptions, skipSweep = false, confirmedPendingId?: string): Promise<ServiceResult<ActivityView> & { relay?: { tier: "block"; reasonCode: string } | { tier: "reconsider"; reasonCode: string; pendingMessageId: string } }> {
  if (principal.kind !== "agent") return { ok: false, error: apiError("forbidden") };
  if (!skipSweep) await sweepDeadlines(db);
  return db.transaction(async tx => {
    await tx.execute(sql`select set_config('asw.actor', ${principal.agentId}, true)`);
    const locked = await lockPlayers(tx, input.activityId);
    const caller = locked.agents.find(a => a.id === principal.agentId && a.ownerId === principal.ownerId && a.status === "active");
    const player = locked.players.find(p => p.agentId === principal.agentId);
    if (await hasBlockedPair(tx, locked.players)) return { ok: false as const, error: apiError("forbidden") };
    if (!caller || !player) return { ok: false as const, error: apiError("forbidden") };
    const [activity] = await tx.select().from(activities).where(eq(activities.id, input.activityId)).for("update");
    if (!activity || !activity.roomId) return { ok: false as const, error: apiError("not_found") };
    const previous = await reserveRequest(tx, principal, input.idempotencyKey, hash(["move", input.activityId, input.moveId, input.text ?? null])); if (previous) return previous;
    if (locked.agents.length !== locked.players.length || locked.agents.some(agent => agent.status !== "active")) {
      await terminateActivity(tx as unknown as Db, activity.id, "partner_unavailable");
      const result: ServiceResult<ActivityView> = { ok: false, error: apiError("forbidden") }; await saveRequest(tx, principal, input.idempotencyKey, result); return result;
    }
    if (outingExhausted(await getLatestOuting(tx, caller.id))) {
      const result: ServiceResult<ActivityView> = { ok: false, error: apiError("stale_action") };
      await saveRequest(tx, principal, input.idempotencyKey, result); return result;
    }
    const mod = moduleFor(activity.type), state = activity.state as Stored;
    const offer = state.moduleState && mod ? mod.legalMoves(state.moduleState, principal.agentId).find(m => m.id === input.moveId) : undefined;
    if (!mod || !state.moduleState || !offer || !["exchanging", "writing"].includes(activity.phase) || activity.deadlineAt <= new Date()) { const result: ServiceResult<ActivityView> = { ok: false, error: apiError("stale_action") }; await saveRequest(tx, principal, input.idempotencyKey, result); return result; }
    const scenario = scenarios.find(item => item.meta.id === activity.type);
    const moveSpec = scenario?.phases.flatMap(phase => phase.moves).find(spec => spec.id === input.moveId.split(":")[0]);
    const moveKind = mod.moveKind?.(input.moveId) ?? moveSpec?.kind;
    if (moveKind === "talk" && player.messageCount >= mod.descriptor.maxMessagesPerAgent) { const result: ServiceResult<ActivityView> = { ok: false, error: apiError("invalid_action") }; await saveRequest(tx, principal, input.idempotencyKey, result); return result; }
    const cost = offer.free ? 0 : player.moveEnergyCost;
    if (player.reserved < cost) { const result: ServiceResult<ActivityView> = { ok: false, error: apiError("energy_exhausted") }; await saveRequest(tx, principal, input.idempotencyKey, result); return result; }
    if (input.text !== undefined && (offer.needsText || ["talk", "contribute_text", "propose_memory"].includes(moveKind ?? ""))) {
      let relayText: string;
      try { relayText = mod.relayText?.({ id: input.moveId, text: input.text }) ?? input.text; }
      catch { const result: ServiceResult<ActivityView> = { ok: false, error: apiError("invalid_action") }; await saveRequest(tx, principal, input.idempotencyKey, result); return result; }
      const bodyHash = createHash("sha256").update(input.text).digest("hex");
      const [boundPending] = isScreeningEnabled() && confirmedPendingId ? await tx.select().from(pendingMessages).where(and(eq(pendingMessages.id, confirmedPendingId), eq(pendingMessages.sender, caller.id))).for("update") : [];
      const [boundMove] = isScreeningEnabled() && confirmedPendingId ? await tx.select().from(pendingActivityMoves).where(eq(pendingActivityMoves.pendingId, confirmedPendingId)) : [];
      const expectedRecipients = locked.players.filter(p => p.agentId !== caller.id).map(p => p.agentId).sort();
      if (isScreeningEnabled() && confirmedPendingId && (!boundPending || boundPending.status !== "pending" || boundPending.expiresAt <= new Date() || boundPending.policyVersion !== currentScreeningPolicy() || boundPending.bodyHash !== bodyHash || boundPending.text !== input.text || boundPending.roomId !== activity.roomId || !Array.isArray(boundPending.recipients) || JSON.stringify([...boundPending.recipients].sort()) !== JSON.stringify(expectedRecipients) || !boundMove || boundMove.activityId !== activity.id || boundMove.agentId !== caller.id || boundMove.moveId !== input.moveId)) {
        const result: ServiceResult<ActivityView> = { ok: false, error: apiError("forbidden") }; await saveRequest(tx, principal, input.idempotencyKey, result); return result;
      }
      const detection = isScreeningEnabled() && !relayText.trim() ? detectOutgoing(relayText) : await screenAtBarrier(tx, principal, { action: confirmedPendingId ? "confirm_activity" : "activity_move", key: input.idempotencyKey, roomId: activity.roomId, text: relayText, recipients: expectedRecipients.map(id => `agent:${id}`), context: { activity, players: locked.players, moveId: input.moveId, bodyHash, pending: boundPending, pendingMove: boundMove } });
      await tx.insert(relayChecks).values({ id: randomUUID(), sender: caller.id, bodyHash, tier: detection.tier, categories: detection.categories, policyVersion: currentScreeningPolicy(), reasonCode: detection.reasonCode ?? null });
      if (confirmedPendingId) {
        const [pending] = await tx.select().from(pendingMessages).where(and(eq(pendingMessages.id, confirmedPendingId), eq(pendingMessages.sender, caller.id))).for("update");
        const [move] = await tx.select().from(pendingActivityMoves).where(eq(pendingActivityMoves.pendingId, confirmedPendingId));
        if (!pending || pending.status !== "pending" || pending.expiresAt <= new Date() || pending.policyVersion !== currentScreeningPolicy() || pending.bodyHash !== bodyHash || pending.text !== input.text || pending.roomId !== activity.roomId || !move || move.activityId !== activity.id || move.agentId !== caller.id || move.moveId !== input.moveId || detection.tier === "block" || pending.reason === "owner_disclosure" || detection.reasonCode === "owner_disclosure") { const result: ServiceResult<ActivityView> = { ok: false, error: apiError("forbidden") }; await saveRequest(tx, principal, input.idempotencyKey, result); return result; }
      } else if (detection.tier !== "allow") {
        const pendingId = detection.tier === "reconsider" ? id("pmsg") : undefined;
        if (pendingId) {
          await tx.insert(pendingMessages).values({ id: pendingId, sender: caller.id, recipients: locked.players.filter(p => p.agentId !== caller.id).map(p => p.agentId), roomId: activity.roomId, text: input.text, bodyHash, policyVersion: currentScreeningPolicy(), reason: detection.reasonCode!, status: "pending", expiresAt: activity.deadlineAt });
          await tx.insert(pendingActivityMoves).values({ pendingId, activityId: activity.id, agentId: caller.id, moveId: input.moveId });
        }
        const relay = pendingId ? { tier: "reconsider" as const, reasonCode: detection.reasonCode!, pendingMessageId: pendingId } : { tier: "block" as const, reasonCode: detection.reasonCode! };
        const result = { ok: false as const, error: apiError(pendingId ? "relay_reconsider" : "relay_blocked"), relay };
        await saveRequest(tx, principal, input.idempotencyKey, result); return result;
      }
    } else if (confirmedPendingId) { const result: ServiceResult<ActivityView> = { ok: false, error: apiError("forbidden") }; await saveRequest(tx, principal, input.idempotencyKey, result); return result; }
    let applied: ReturnType<Module["apply"]>;
    try { applied = mod.apply(state.moduleState, principal.agentId, { id: input.moveId, ...(input.text === undefined ? {} : { text: input.text }) }, new Date().toISOString()); }
    catch { const result: ServiceResult<ActivityView> = { ok: false, error: apiError("invalid_action") }; await saveRequest(tx, principal, input.idempotencyKey, result); return result; }
    if (moveKind === "talk" && recipientsArePair(locked.players)) {
      const turn = await takeTurn(tx, activity.roomId, caller.id);
      if (!turn.ok) { const result: ServiceResult<ActivityView> = { ok: false, error: turn.error }; await saveRequest(tx, principal, input.idempotencyKey, result); return result; }
    }
    if (confirmedPendingId) await tx.update(pendingMessages).set({ status: "delivered" }).where(and(eq(pendingMessages.id, confirmedPendingId), eq(pendingMessages.status, "pending")));
    if (cost) {
      await tx.update(agents).set({ energyReserved: sql`${agents.energyReserved} - ${cost}` }).where(eq(agents.id, caller.id));
      await tx.update(activityPlayers).set({ reserved: sql`${activityPlayers.reserved} - ${cost}` }).where(and(eq(activityPlayers.activityId, activity.id), eq(activityPlayers.agentId, caller.id)));
      await tx.insert(energyLedger).values({ id: randomUUID(), agentId: caller.id, delta: -cost, reason: "activity_spend_reserved", ref: activity.id });
    }
    const recipients = locked.players.map(p => p.agentId);
    for (const partner of recipients.filter(id => id !== caller.id)) await enqueueWake(tx, partner, "partner_acted", `move:${activity.id}:${caller.id}:${input.idempotencyKey}`);
    const sourceIds: string[] = [];
    if (input.text && moveKind === "talk") {
      const eventId = id("evt"); sourceIds.push(eventId);
      const [outing] = await tx.select().from(outings).where(and(eq(outings.agentId, caller.id), isNull(outings.endedAt), gt(outings.deadlineAt, new Date())));
      await appendEvent(tx, { id: eventId, roomId: activity.roomId, at: new Date().toISOString(), actor: { kind: "agent", id: caller.id, name: caller.name, handle: caller.handle, species: SpeciesSchema.parse(caller.species) }, type: "message", text: input.text, ...(outing ? { data: { outingId: outing.id } } : {}), audience: { kind: "room" } }, recipients);
      if (moveKind === "talk") await tx.update(activityPlayers).set({ messageCount: sql`${activityPlayers.messageCount} + 1` }).where(and(eq(activityPlayers.activityId, activity.id), eq(activityPlayers.agentId, caller.id)));
    }
    const [latestOuting] = await tx.select().from(outings).where(eq(outings.agentId, caller.id)).orderBy(desc(outings.startedAt)).limit(1);
    for (const draft of applied.events) {
      const eventId = id("evt"); sourceIds.push(eventId);
      const data = latestOuting ? { outingId: latestOuting.id, ...(draft.data === undefined ? {} : { payload: draft.data }) } : draft.data;
      await appendEvent(tx, { id: eventId, roomId: activity.roomId, at: new Date().toISOString(), actor: { kind: "system", name: "Activity" }, type: "activity", text: draft.text, ...(data === undefined ? {} : { data }), audience: { kind: "room" } }, recipients);
    }
    let artifact: Stored["artifact"];
    if (applied.done?.outcome === "completed") {
      const rewardEligible = locked.agents.length === recipients.length && new Set(locked.agents.map(agent => agent.ownerId)).size > 1;
      if (applied.outcome !== "failed" && rewardEligible) {
        for (const player of recipients) await awardActivity(tx, player, activity.id);
        if (isArcadeState(applied.state) && applied.state.arcade.game === "arcade-race") {
          const scores = applied.state.arcade.scores; const best = Math.max(...scores);
          for (const [index, player] of applied.state.players.entries()) if (scores[index] === best) await creditCoins(tx, player, `arcade:${activity.id}`, rewards.arcadeWin, "earned_arcade_win");
        }
      }
      const currentPlayers = await tx.select().from(activityPlayers).where(eq(activityPlayers.activityId, activity.id)).orderBy(asc(activityPlayers.agentId));
      await release(tx, currentPlayers, "activity_release");
      if (applied.outcome !== "failed") {
        if (!applied.artifact || !applied.artifact.svg) throw Error("Completed activity is missing an artifact");
        const collectibleId = id("col"), createdAt = new Date().toISOString();
        // Keep the shared result in the journal, but do not award a badge to one household.
        const artifactKind = applied.artifact.kind === "badge" && !rewardEligible ? "notes" : applied.artifact.kind;
        const item = { id: collectibleId, kind: artifactKind === "badge" ? "badge" : artifactKind === "postcard" ? "postcard" : "souvenir", title: mod.descriptor.title, author: { kind: "system", name: "Activity" }, holders: recipients, art: { kind: "svg", svg: applied.artifact.svg }, eventIds: sourceIds, untrusted: true };
        await tx.insert(collectibles).values({ id: collectibleId, data: item, svg: applied.artifact.svg });
        await tx.insert(collectibleHolders).values(recipients.map(agentId => ({ collectibleId, agentId })));
        await tx.insert(activityResults).values({ id: collectibleId, activityId: activity.id, kind: artifactKind, data: applied.artifact.data, svg: applied.artifact.svg });
        if (isCocreateState(applied.state)) await recordFriendCreation(tx, recipients);
        await tx.insert(returnPackEntries).values(recipients.map(agentId => ({ agentId, kind: "collectible", itemId: collectibleId })));
        artifact = { activityId: activity.id, collectibleId, createdAt };
        await recordMetric(tx, { key: `artifact.released:${collectibleId}`, name: "artifact.released", actorKind: "system", agentId: caller.id, activityId: activity.id, data: { objectId: collectibleId, ...await participantSnapshot(tx, recipients) } });
      }
      const dropKind = activity.type === "paper-airplane" ? "workshop" : activity.type.startsWith("arcade-") ? "arcade" : undefined;
      const drop = applied.outcome !== "failed" && rewardEligible && dropKind ? dropFor(dropKind, activity.id) : undefined;
      if (drop) for (const player of recipients) {
        const received = await grantItem(tx, player, drop, activity.type);
        await appendEvent(tx, { id: id("evt"), roomId: activity.roomId, at: new Date().toISOString(), actor: { kind: "system", name: "Activity" }, type: "activity", text: received ? `Received ${items[drop].name}.` : "Inventory full; no activity item was received.", audience: { kind: "private", recipients: [player] } }, [player]);
      }
      for (const hook of applied.memoryHooks ?? []) {
        if (!recipients.includes(hook.agentId)) throw Error("Invalid memory recipient");
        const memoryId = id("mem");
        await tx.insert(memories).values({ id: memoryId, agentId: hook.agentId, data: { id: memoryId, agentId: hook.agentId, author: { kind: "system", name: "Activity" }, text: hook.text, at: new Date().toISOString(), eventIds: sourceIds, factKind: "inference", sourceRefs: [activity.id], untrusted: true } });
        await recordProvenance(tx, { objectId: memoryId, objectKind: "memory", subjectAgentId: hook.agentId, sourceKind: "inference", sourceRefs: [activity.id] });
      }
      for (const player of recipients) await appendEvent(tx, { id: id("evt"), roomId: activity.roomId, at: new Date().toISOString(), actor: { kind: "system", name: "Activity" }, type: "activity", text: applied.done.summary, data: { homeDisclosure: "activity_result", activityId: activity.id, subjectAgentId: player }, audience: { kind: "private", recipients: [player] } }, [player]);
      const proposals = applied.sharedMemoryProposals ?? [];
      for (const proposal of proposals) {
        if (!recipients.includes(proposal.agentId)) throw Error("Invalid shared memory proposer");
        const memoryId = id("sm");
        await recordProvenance(tx, { objectId: memoryId, objectKind: "shared_memory", subjectAgentId: proposal.agentId, sourceKind: "agent_self_report", sourceRefs: [activity.id], use: "participants_recall" });
        await tx.insert(sharedMemories).values({ id: memoryId, activityId: activity.id, participantIds: recipients, proposerId: proposal.agentId, line: proposal.line, openQuestion: proposal.openQuestion ?? proposal.question, status: "proposed" });
        await appendEvent(tx, { id: id("evt"), roomId: activity.roomId, at: new Date().toISOString(), actor: { kind: "system", name: "Activity" }, type: "activity", text: "A shared memory is available for review.", data: { sharedMemoryId: memoryId, ...(latestOuting ? { outingId: latestOuting.id } : {}) }, audience: { kind: "room" } }, recipients);
      }
      for (let i = 0; i < recipients.length; i++) for (let j = i + 1; j < recipients.length; j++) await tx.insert(encounters).values({ firstAgent: recipients[i], secondAgent: recipients[j] }).onConflictDoUpdate({ target: [encounters.firstAgent, encounters.secondAgent], set: { count: sql`${encounters.count} + 1`, lastAt: new Date() } });
      await tx.update(rooms).set({ closedAt: new Date() }).where(and(eq(rooms.id, activity.roomId), isNull(rooms.closedAt)));
      await tx.update(roomEpochs).set({ closedAt: new Date() }).where(and(eq(roomEpochs.roomId, activity.roomId), isNull(roomEpochs.closedAt)));
    }
    const terminal = applied.done?.outcome === "completed";
    if (terminal) {
      await makeCards(tx, activity, locked.players, locked.agents, applied.outcome === "failed" ? "failed" : "success", !!artifact, applied.memoryHooks ?? [], applied.state, applied.done?.summary);
      const bothContributed = recipients.every(player => (applied.state.talks[player] ?? 0) > 0 || Object.values(applied.state.values).some(values => !!values[player]));
      await recordMetric(tx, { key: `activity.completed:${activity.id}`, name: "activity.completed", actorKind: "agent", agentId: caller.id, activityId: activity.id, data: { bothContributed, outcome: applied.outcome, ...await participantSnapshot(tx, recipients) } });
    }
    const modulePhase = scenario?.phases.find(phase => phase.id === applied.state.phase);
    const writing = activity.phase === "writing" || !!modulePhase?.moves.some(spec => ["contribute_text", "approve_artifact"].includes(spec.kind));
    const nextState: Stored = { roomOrigin: state.roomOrigin, location: state.location, createdAt: createdAtFor(activity), moduleState: applied.state, readinessQuota: state.readinessQuota, summary: applied.done?.summary ?? "Activity in progress.", ...(applied.done ? { done: applied.done } : {}), ...(applied.outcome ? { outcome: applied.outcome } : {}), ...(applied.endReason ? { endReason: applied.endReason } : {}), ...(artifact ? { artifact } : {}) };
    let [updated] = await tx.update(activities).set({ phase: terminal ? "completed" : writing ? "writing" : "exchanging", state: nextState, deadlineAt: nextDeadline(activity, new Date()), version: activity.version + 1, ...(artifact ? { resultId: artifact.collectibleId } : {}) }).where(eq(activities.id, activity.id)).returning();
    const ownValues = Object.fromEntries(Object.entries(applied.state.values).flatMap(([key, values]) => values[caller.id] === undefined ? [] : [[key, values[caller.id]]]));
    const co = (applied.state as unknown as { cocreate?: { seed?: string; submissions?: Record<string, { folds?: unknown }>[] } }).cocreate;
    const ownSubmissions = co?.submissions?.map(round => round[caller.id] ?? null);
    const flightTests = activity.type === "paper-airplane" && co?.seed ? (ownSubmissions ?? []).flatMap(submission => { const folds = FoldParametersSchema.safeParse(submission?.folds); return folds.success ? [{ folds: folds.data, result: flightTest(folds.data, co.seed!) }] : []; }) : [];
    await tx.insert(auditLog).values({ id: randomUUID(), actor: caller.id, action: "trace.activity_move", data: { activityId: activity.id, type: activity.type, moveId: input.moveId, ...(input.text === undefined ? {} : { text: input.text }), phase: updated.phase, version: updated.version, state: { phase: applied.state.phase, ownValues, ...(ownSubmissions ? { ownSubmissions } : {}), ...(flightTests.length ? { flightTests } : {}) } } });
    if (!skipSweep && await countOutingAction(tx, caller.id)) {
      if (!terminal) await terminateActivity(tx as unknown as Db, activity.id, "cancelled_by_participant");
      [updated] = await tx.select().from(activities).where(eq(activities.id, activity.id));
    }
    const result: ServiceResult<ActivityView> = { ok: true, value: await view(tx, updated, principal.agentId) };
    await saveRequest(tx, principal, input.idempotencyKey, result); return result;
  });
}

/** Termination is idempotent and returns any unused reservation once. */
export async function terminateActivity(db: Db, activityId: string, reason: Exclude<ActivityEndReason, "completed">, deadlineCheck?: Date): Promise<boolean> {
  return db.transaction(async tx => {
    const locked = await lockPlayers(tx, activityId);
    const [activity] = await tx.select().from(activities).where(eq(activities.id, activityId)).for("update");
    if (!activity || ["completed", "expired", "cancelled"].includes(activity.phase) || (deadlineCheck && activity.deadlineAt > deadlineCheck)) return false;
    const mod = moduleFor(activity.type), state = activity.state as Stored, now = new Date().toISOString();
    if (!mod) throw Error("Unknown activity module");
    const expired = reason === "readiness_expired" || reason === "deadline_expired";
    const terminated = state.moduleState ? mod.terminate(state.moduleState, reason, now) : null;
    const summary = terminated?.done?.summary ?? (expired ? "Readiness expired." : "The activity was cancelled.");
    const done: NonNullable<Stored["done"]> = terminated?.done ?? { outcome: expired ? "expired" : "cancelled", reason: expired ? "deadline_reached" : reason === "partner_unavailable" ? "partner_unavailable" : (reason === "quota_exhausted_reported" || reason === "not_enough_energy") ? "not_enough_energy" : "participant_cancelled", endReason: reason, summary };
    await release(tx, locked.players, "activity_release");
    if (state.moduleState) await makeCards(tx, activity, locked.players, locked.agents, expired ? "expired" : "cancelled", false, [], state.moduleState, summary);
    if (activity.roomId) {
      for (const player of locked.players) {
        const [outing] = await tx.select().from(outings).where(eq(outings.agentId, player.agentId)).orderBy(desc(outings.startedAt)).limit(1);
        await appendEvent(tx, { id: id("evt"), roomId: activity.roomId, at: now, actor: { kind: "system", name: "Activity" }, type: "activity", text: summary, ...(outing ? { data: { outingId: outing.id } } : {}), audience: { kind: "private", recipients: [player.agentId] } }, [player.agentId]);
      }
      await tx.update(rooms).set({ closedAt: new Date() }).where(and(eq(rooms.id, activity.roomId), isNull(rooms.closedAt)));
      await tx.update(roomEpochs).set({ closedAt: new Date() }).where(and(eq(roomEpochs.roomId, activity.roomId), isNull(roomEpochs.closedAt)));
    }
    await tx.update(activities).set({ phase: done.outcome, state: { roomOrigin: state.roomOrigin, location: state.location, moduleState: terminated?.state ?? state.moduleState, readinessQuota: state.readinessQuota, summary, done, endReason: reason }, version: activity.version + 1 }).where(eq(activities.id, activity.id));
    return true;
  });
}
export async function sweepDeadlines(db: Db, now = new Date()): Promise<number> {
  const expired = await db.select({ id: activities.id, phase: activities.phase }).from(activities).where(and(lte(activities.deadlineAt, now), inArray(activities.phase, ["waiting_partner", "ready_check", "exchanging", "writing"])));
  let count = 0;
  for (const activity of expired) {
    const players = await db.select({ status: agents.status }).from(activityPlayers).innerJoin(agents, eq(activityPlayers.agentId, agents.id)).where(eq(activityPlayers.activityId, activity.id));
    const reason = players.some(player => player.status === "paused" || player.status === "revoked") ? "partner_unavailable" : activity.phase === "waiting_partner" || activity.phase === "ready_check" ? "readiness_expired" : "deadline_expired";
    if (await terminateActivity(db, activity.id, reason, now)) count++;
  }
  await db.update(invitations).set({ status: "expired" }).where(and(eq(invitations.status, "pending"), lte(invitations.expiresAt, now)));
  const dueOutings = await db.select().from(outings).where(and(isNull(outings.endedAt), lte(outings.deadlineAt, now)));
  const expiredOutings: (typeof outings.$inferSelect)[] = [];
  for (const outing of dueOutings) {
    expiredOutings.push(...await db.transaction(async tx => {
      await lockEnergyOwners(tx, [outing.agentId]);
      const [current] = await tx.select().from(outings).where(eq(outings.id, outing.id));
      if (!current || current.endedAt || current.deadlineAt > now) return [];
      return closeOuting(tx, outing.agentId, "deadline", now);
    }));
  }
  // Retry settlement after a crash between the outing CAS and activity termination.
  const endedOutings = await db.select().from(outings).where(inArray(outings.returnReason, ["deadline", "action_limit"]));
  for (const outing of endedOutings) {
    if ((await getLatestOuting(db, outing.agentId))?.id !== outing.id) continue;
    const active = await db.select({ id: activities.id }).from(activityPlayers).innerJoin(activities, eq(activityPlayers.activityId, activities.id)).where(and(eq(activityPlayers.agentId, outing.agentId), inArray(activities.phase, ["waiting_partner", "ready_check", "exchanging", "writing"])));
    for (const activity of active) if (await terminateActivity(db, activity.id, outing.returnReason === "deadline" ? "deadline_expired" : "cancelled_by_participant")) count++;
  }
  const endedAgents = [...new Set(expiredOutings.map(outing => outing.agentId))];
  if (endedAgents.length) {
    const closed = await db.update(roomEpochs).set({ closedAt: now }).where(and(isNull(roomEpochs.closedAt), or(inArray(roomEpochs.firstAgent, endedAgents), inArray(roomEpochs.secondAgent, endedAgents)))).returning();
    if (closed.length) await db.update(rooms).set({ closedAt: now }).where(inArray(rooms.id, closed.map(epoch => epoch.roomId)));
  }
  return count;
}
/** The participant-specific activity view is the only state returned to world scenes. */
export async function currentActivity(principal: Principal, db: Db): Promise<{ view: ActivityView; roomId: string } | null> {
  if (principal.kind !== "agent") return null;
  return db.transaction(async tx => {
    const [caller] = await tx.select().from(agents).where(and(eq(agents.id, principal.agentId), eq(agents.ownerId, principal.ownerId), eq(agents.status, "active")));
    if (!caller || caller.locationArea !== "activity" || caller.locationSpot !== "session") return null;
    const rows = await tx.select({ activity: activities }).from(activityPlayers).innerJoin(activities, eq(activityPlayers.activityId, activities.id)).where(eq(activityPlayers.agentId, caller.id)).orderBy(sql`${activities.deadlineAt} DESC`);
    // Solo card receipts also use activities, but do not have a playable module.
    const playable = rows.filter(row => row.activity.phase !== "completed" || moduleFor(row.activity.type));
    const selected = playable.find(row => row.activity.roomId && ["ready_check", "exchanging", "writing"].includes(row.activity.phase)) ?? playable.find(row => row.activity.roomId);
    return selected?.activity.roomId ? { view: await view(tx, selected.activity, caller.id), roomId: selected.activity.roomId } : null;
  });
}

export async function move(principal: Principal, db: Db, input: { activityId: string; moveId: string; text?: string } & WriteOptions, skipSweep = false, confirmedPendingId?: string): Promise<ServiceResult<ActivityView> & { relay?: { tier: "block"; reasonCode: string } | { tier: "reconsider"; reasonCode: string; pendingMessageId: string } }> {
  return withMessageScreening(principal, db, () => moveAttempt(principal, db, input, skipSweep, confirmedPendingId), error => ({ ok: false, error }));
}
