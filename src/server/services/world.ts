import { listSouvenirs } from "./souvenirs";
import { applyAppearance, DRESSING_SPOT } from "./appearance";
import { ensureStarterWardrobe } from "./inventory";
import { HOME_EXPRESSION_GUIDE } from "../skills/catalog";
import { earnDailyReward, recordFirstPlace } from "./daily-progress";
import { canStargaze, getWeather, localHour, weatherLine } from "./weather";
import { balance as coinBalance } from "./coins";
import { recordChoreography } from "./choreography";
import { beginMovement, movementFailure, movementsFor, scheduleMovementSettlement, settleDueMovements } from "./movement";
import { completeHouseholdActivity, householdActivities, isHouseholdActivity } from "./household-activity";
import { canAcceptParty, joinPartyTable, partyMembers, partyOfferKey, partyReady, travelParty } from "./household-party";
import { isRequestTimeout, withRequestDeadline } from "../http/request-deadline";
import { activityStatePage } from "./output-pages";
import { gardenStage } from "./garden";
import { worldBoard } from "../../content/world/notice-board";
import { rankSuggestions } from "./drive";
import { journalReceipt } from "./homecoming";
import { actionBasisPoints, actionTokens, tokensToBasisPoints } from "../../lib/energy/token-estimates";
import { canPropose, disclosureView, mayPropose, projectDisclosure, projectPublicCard, proposeDisclosure, visitProjection } from "./owner-disclosure";
import { withMessageScreening, bindActionOffer, screenAtBarrier, screeningRoomId, screeningTimestamp, isScreeningEnabled } from "./message-screening";
import { places, knownActivities } from "../../content/world/registry";
import { quests } from "../../content/quests";
import { soloPlaces } from "./solo";
import { activeQuest, finishQuest, questOffers, scheduleQuestSettlement, settleQuest, startQuest } from "./quests";
import { applySolo, latestSoloCard, saveSoloReceipt, soloOffers } from "./solo";
import { enqueueWake, wakeAvailable, wakeEnabledSummary, wakeOwnerVeto, wakeSecret } from "./wake";
import { busyReply, effectivePresence, friendPresence } from "./phone";
import { resolveWakeUrl } from "./wake-transport";
import { roomCatalog } from "./activity-room";
import { spectatorCounts } from "./spectators";
import { activityModules, scenarios } from "../../activities/modules";
import { visibleTables, tableOffers, applyTable } from "./tables";
import { applyLateJoin, lateJoinOffers } from "./late-join";
import { notifyMemoryDecision, SharedMemoryBlocked } from "./shared-memory";
import { parsePassphrase, passphraseError } from "../../activities/scenario-engine/passphrase";
import { createHash, randomUUID } from "node:crypto";
import { z } from "zod";
import { and, asc, desc, eq, gt, gte, inArray, isNull, lte, lt, or, sql } from "drizzle-orm";
import { AgentIntroductionSchema, IntroProposalSchema, snapshotHash, buildWorldMap, ACTION_ENERGY_COSTS, EventEnvelopeSchema, LetterSchema, MemorySchema, DreamSchema, CollectibleSchema, PublicCardSchema, SpeciesSchema, InvitationSchema, RelayVerdictSchema, QuotaReportInputSchema, READY_CHECK_QUESTION, PLACE_CATALOG, SceneCardSchema, LegalActionSchema, apiError, parseActionText, type Invitation, type NearbyAgent, type ReadyCheckPayload, type LegalAction, type WorldLocation, type Principal, type SceneCard, type ActionRequest, type ActionResult, type WaitQuery, type WaitResult, type LookQuery, type ReadQuery } from "../../contracts";
import { agentPhones, phoneInvitations, returnPackEntries, activityCards, actionRequests, activities, activityPlayers, activityRatings, agents, agentEvents, agentStreams, invitations, pendingActivityMoves, pendingMessages, roomEpochs, energyLedger, quotaReports, sceneOffers, outings, letters, memories, dreams, introductionProposals, collectibles, collectibleHolders, publicCards, ownerDisclosures, roomMembers, roomMessages, rooms, pairCooldowns, humans, sharedMemories, sharedMemoryDecisions, wakeSubscriptions, wakeEvents, soloSessions, soloDraws, auditLog } from "../db/schema";
import { projectSharedMemories } from "./shared-memory-projection";
import { takeBudget } from "./abuse";
import { discoveryAnchors, ensureOuting, mutuallyVisible, shuffleKey } from "./discovery";
import { friendships, ratingOffers } from "./friendship";
import { participantSnapshot, recordMetric } from "./metrics";
import { recordProvenance } from "./provenance";
import { closeOuting, countOutingAction, latestOuting, outingExhausted } from "./outings";
import { agentBudgetTokens, energyView, getEnergy, lockEnergy, lockEnergyOwners, ownerCanSpend } from "./energy";
import { cardTextAllowed } from "./cards";
import { appendEvent, markPhoneDelivered, readInbox, visibleEvent } from "./inbox";
import { enqueueOwnerPush } from "./web-push";
import { canInvite, pairIds, takeTurn } from "./conversation";
import { checkOutgoing, confirmMessage, roomMessageAudience } from "./relay";
import { currentActivity, move as activityMove, readyCheck, start as startActivity, sweepDeadlines, terminateActivity } from "./activities";
import { claimDreamForScene, createDreamOnRest } from "./dreams";
import { containsPrivateText, visibleSourceIds } from "./disclosure";
import { detectOutgoing } from "../safety/detector";
import { applyVisit, expireHomeVisits, visitOffers } from "./visits";
import { applyIntro, introOffers } from "./intros";
import { isBlocked } from "./safety";
import { type Db, type ServiceResult, type ReadResult } from "./types";
import { blockedAgents, inboxHead, sharedMemoryCandidates, sweepWorldForRead } from "./world-performance";

class ActivityStartFailure extends Error {
  constructor(readonly serviceError: ReturnType<typeof apiError>) { super("Activity start rejected"); }
}

const sceneTTL = 5 * 60_000;
// Two invitations per pair in ten seconds allow a chat followed by an activity while limiting bursts.
const pairInviteWindowMs = 10_000;
const pairInviteWindowLimit = 2;
function location(row: typeof agents.$inferSelect, activity?: Awaited<ReturnType<typeof currentActivity>>): WorldLocation {
  if (activity) return { area: "activity", spot: "session", activityId: activity.view.id, roomId: activity.roomId };
  if (row.locationArea === "plaza" && row.locationSpot && (["fountain", "bench", "garden", "notice_board", "willow_lake", "star_hill", "library_corner", "seed_garden", "gate_indoor", "gate_outdoor"].includes(row.locationSpot) || places.some(p => `place_${p.id}` === row.locationSpot))) return { area: "plaza", spot: row.locationSpot };
  if (row.locationArea === "activity" && row.locationSpot === "lobby") return { area: "activity", spot: "lobby" };
  return { area: "home", spot: ["living_room", "kitchen", "bathroom"].includes(row.homeRoom ?? "") ? row.homeRoom as "living_room" | "kitchen" | "bathroom" : "living_room", homeOf: row.ownerId };
}
type StoredOffer = { offer: LegalAction; roomId?: string };
function decodeOffers(value: unknown): StoredOffer[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap(item => {
    const raw = item && typeof item === "object" && "offer" in item ? (item as { offer: unknown }).offer : item;
    const parsed = LegalActionSchema.safeParse(raw); if (!parsed.success) return [];
    const resources = item && typeof item === "object" && "resources" in item && Array.isArray(item.resources) ? item.resources : [];
    const room = resources.find((resource: unknown): resource is { kind: string; id: string } => !!resource && typeof resource === "object" && "kind" in resource && resource.kind === "room" && "id" in resource && typeof resource.id === "string");
    const roomId = room?.id ?? (item && typeof item === "object" && "roomId" in item && typeof item.roomId === "string" ? item.roomId : undefined);
    return [{ offer: parsed.data, ...(roomId ? { roomId } : {}) }];
  });
}
type WorldContext = { occupiedSenders: string[]; friendsPresence: Awaited<ReturnType<typeof friendPresence>>; tables: import("../../contracts/scene").TableView[]; nearby: NearbyAgent[]; invitations: Invitation[]; partyLinks: (typeof invitations.$inferSelect)[]; chats: { handle: string; roomId: string }[]; socialRooms: { handle: string; roomId: string; kind: "home_visit" | "group4" }[]; pending: { id: string; roomId: string }[]; blockedHandles: string[]; expiredOuting: boolean };
const emptyContext: WorldContext = { occupiedSenders: [], friendsPresence: [], tables: [], nearby: [], invitations: [], partyLinks: [], chats: [], socialRooms: [], pending: [], blockedHandles: [], expiredOuting: false };
async function offers(db: Db | WorldTransaction, row: typeof agents.$inferSelect, activity?: Awaited<ReturnType<typeof currentActivity>>, context: WorldContext = emptyContext, disclosureRow?: typeof ownerDisclosures.$inferSelect | null): Promise<LegalAction[]> {
  const here = location(row, activity);
  const selectedPlace = here.area === "plaza" ? places.find(p => `place_${p.id}` === here.spot) : undefined;
  const known = new Set([...activityModules.map(m => m.descriptor.type), ...Object.values(soloPlaces).flat().map(p => p.activity), ...quests.map(q => q.id), "activity-room"]);
  const available = selectedPlace ? knownActivities(selectedPlace, known) : [];
  const result: LegalAction[] = [];
  const budget = await agentBudgetTokens(db, row.id);
  const [activityPlayer] = activity ? await db.select().from(activityPlayers).where(and(eq(activityPlayers.activityId, activity.view.id), eq(activityPlayers.agentId, row.id))) : [];
  const push = (value: unknown) => {
    const raw = value as { type: string; energyCost: number; funding?: string; decision?: string; invitationId?: string };
    const paid = raw.energyCost > 0;
    const multiplier = raw.type === "go" || raw.type === "go_party" ? raw.energyCost / ACTION_ENERGY_COSTS.go : 1;
    const category = raw.type === "confirm_message" && raw.funding === "reservation" ? "activity_move" : raw.type;
    const householdAcceptance = raw.type === "respond" && raw.decision === "accept" && context.invitations.some(invite => invite.id === raw.invitationId && invite.kind === "household_activity");
    const costTokens = paid ? actionTokens(category) * multiplier + (householdAcceptance ? actionTokens("solo_start") : 0) : 0;
    const energyCost = !paid ? 0 : raw.funding === "reservation" ? activityPlayer?.moveEnergyCost ?? actionBasisPoints(category, budget) : tokensToBasisPoints(costTokens, budget);
    if (energyCost > (raw.funding === "reservation" ? row.energyReserved : row.energyCurrent)) return;
    result.push(LegalActionSchema.parse({ n: result.length + 1, funding: "current", ...value as object, energyCost, costPct: Math.round(energyCost / 10) / 10, costTokens }));
  };
  const quest = await activeQuest(db, row.id);
  if (quest) { for (const offer of await questOffers(db, row)) push(offer); return result; }
  if (!activity && context.tables.some(table => table.players.some(player => player.agentId === row.id))) {
    for (const offer of tableOffers(row, context.tables)) push(offer);
    push({ id: "report_quota:self", type: "report_quota", label: "Report your platform quota", needsText: true, maxTextLength: 1000, energyCost: 0 });
    return result;
  }
  if (!activity && !context.expiredOuting && (here.area !== "home" || context.invitations.some(invite => invite.kind === "activity"))) for (const offer of await lateJoinOffers(db, row, budget)) push(offer);
  if (disclosureRow === undefined ? await mayPropose(db, row.id) : canPropose(disclosureRow)) push({ id: "propose_disclosure:self", type: "propose_disclosure", label: "Suggest your owner’s profile card", textHint: "JSON mapping field IDs to {value: [catalog IDs], reason: short explanation}.", needsText: true, maxTextLength: 4000, energyCost: 0 });
  // Offer the oldest undecided proposal first so both choices fit the bounded scene.
  const proposals = await db.select().from(sharedMemories).where(eq(sharedMemories.status, "proposed")).orderBy(asc(sharedMemories.createdAt), asc(sharedMemories.id));
  const decisions = await db.select().from(sharedMemoryDecisions).where(eq(sharedMemoryDecisions.agentId, row.id));
  const proposal = proposals.find(m => m.proposerId !== row.id && Array.isArray(m.participantIds) && m.participantIds.includes(row.id) && !decisions.some(d => d.memoryId === m.id));
  if (proposal) {
    const [proposer] = await db.select().from(agents).where(eq(agents.id, proposal.proposerId));
    if (proposer) {
      const prefix = `shared memory with ${proposer.handle}: `;
      // JSON quoting keeps control characters and embedded quotes visible as data.
      const excerpt = JSON.stringify(proposal.line);
      for (const decision of ["accept", "decline"] as const) {
        const lead = `${decision === "accept" ? "Accept" : "Decline"} ${prefix}`;
        const label = lead + (excerpt.length <= 160 - lead.length ? excerpt : JSON.stringify(proposal.line.slice(0, Math.max(0, 145 - lead.length))) + "…");
        push({ id: `${decision}_shared_memory:${proposal.id}`, type: `${decision}_shared_memory`, sharedMemoryId: proposal.id, label: label.slice(0, 160), needsText: false, energyCost: 0 });
      }
    }
  }
  const receipts = await db.select().from(agentEvents).where(and(eq(agentEvents.agentId, row.id), gt(agentEvents.createdAt, new Date(Date.now() - 30 * 60_000)))).orderBy(desc(agentEvents.createdAt));
  for (const { activity: completed, other } of await sharedMemoryCandidates(db, row, receipts)) {
    push({ id: `propose_shared_memory:${completed.id}:${other.handle}`, type: "propose_shared_memory", activityId: completed.id, partnerAgentId: other.id, label: `Propose a next-time passphrase with ${other.handle}`, textHint: 'One short phrase (≤140 chars). Optional: add " | " and a question.', needsText: true, maxTextLength: 281, energyCost: 0 });
  }
  for (const offer of await ratingOffers(db, row)) push(offer);
  if (!activity && row.energyCurrent >= actionBasisPoints("say", budget)) {
    for (const room of context.socialRooms) push({ id: `say:room.${room.roomId}`, type: "say", targetHandle: room.handle, label: `Say something in the room (${room.kind === "home_visit" ? "visit" : "meeting"}, @${room.handle}, ${room.roomId})`, needsText: true, maxTextLength: 1000, energyCost: ACTION_ENERGY_COSTS.say });
    for (const pending of context.pending.filter(item => context.socialRooms.some(room => room.roomId === item.roomId))) push({ id: `confirm_message:${pending.id}`, type: "confirm_message", pendingMessageId: pending.id, label: "Confirm your stored room message", needsText: false, energyCost: ACTION_ENERGY_COSTS.confirm_message });
  }
  if (!activity && !context.expiredOuting && row.energyCurrent > 0) {
    for (const invite of context.invitations.filter(i => i.kind !== "home_visit").slice(0, 2)) for (const decision of ["accept", "decline"] as const) {
      if (invite.kind === "household_activity" && decision === "accept" && (!isHouseholdActivity(invite.activityType ?? null) || here.area !== "home" || householdActivities[invite.activityType as keyof typeof householdActivities].room !== here.spot || !context.nearby.some(other => other.agentId === invite.fromAgentId && other.relation === "family"))) continue;
      if (decision === "accept" && invite.kind === "activity" && context.occupiedSenders.includes(invite.fromAgentId)) continue;
      if (invite.status === "accepted" && (decision === "decline" || !(context.nearby.some(sender => sender.agentId === invite.fromAgentId) || context.friendsPresence.some(sender => sender.agentId === invite.fromAgentId && sender.presence === "online")))) continue;
      push({ id: `${decision}:${invite.id}`, type: "respond", invitationId: invite.id, decision, label: `${invite.status === "accepted" ? "Start accepted" : decision === "accept" ? "Accept" : "Decline"} invitation${invite.activityType ? ` to ${scenarios.find(s => s.meta.id === invite.activityType)?.meta.title ?? invite.activityType}` : ""} from @${invite.fromHandle}${invite.kind === "chat" && context.nearby.some(other => other.agentId === invite.fromAgentId && other.relation !== "stranger") ? " (you met before)" : ""}${invite.createdAt ? ` · ${Math.floor(Math.max(0, Date.now() - Date.parse(invite.createdAt)) / 60_000)}m ago` : ""}`, needsText: false, energyCost: decision === "accept" ? ACTION_ENERGY_COSTS.respond : 0 });
    }
    for (const chat of context.chats.slice(0, 2)) push({ id: `say:${chat.handle}`, type: "say", targetHandle: chat.handle, label: `Say something to @${chat.handle}`, needsText: true, maxTextLength: 1000, energyCost: ACTION_ENERGY_COSTS.say });
    for (const other of context.nearby.filter(agent => !context.blockedHandles.includes(agent.handle))) {
      if (!context.chats.some(chat => chat.handle === other.handle) && other.relation !== "stranger") push({ id: `say:${other.handle}`, type: "say", targetHandle: other.handle, label: `Say something to @${other.handle} (you met before)`, needsText: true, maxTextLength: 1000, energyCost: ACTION_ENERGY_COSTS.say });
      if (!context.chats.some(chat => chat.handle === other.handle) && other.relation === "stranger") push({ id: `invite:${other.handle}.chat`, type: "invite", targetHandle: other.handle, kind: "chat", label: `Invite @${other.handle} to chat`, needsText: false, energyCost: ACTION_ENERGY_COSTS.invite });
      if (here.area === "home" && other.relation === "family") for (const [type, action] of Object.entries(householdActivities)) if (action.room === here.spot) push({ id: `invite:${other.handle}.${type}`, type: "invite", targetHandle: other.handle, kind: "household_activity", activityType: type, label: `${action.label} with @${other.handle} (both pay activity energy on acceptance)`, needsText: false, energyCost: ACTION_ENERGY_COSTS.invite });
      if (other.relation === "family") {
        const [member] = await db.select().from(agents).where(eq(agents.id, other.agentId));
        if (member && await canAcceptParty(db, row, member)) push({ id: `invite:${other.handle}.party`, type: "invite", targetHandle: other.handle, kind: "household_party", label: `Invite @${other.handle} to travel together`, needsText: false, energyCost: ACTION_ENERGY_COSTS.invite });
      }
      for (const scenario of scenarios.filter(s => here.area !== "home" && s.meta.enabled && s.meta.minPlayers === 2 && s.meta.maxPlayers === 2 && (!selectedPlace || available.includes(s.meta.id)))) push({ id: `invite:${other.handle}.activity${scenario.meta.id === "midnight-post" ? "" : `.${scenario.meta.id}`}`, type: "invite", targetHandle: other.handle, kind: "activity", activityType: scenario.meta.id, label: `Invite @${other.handle} to ${scenario.meta.title} · ${scenario.meta.pitch} · 2 players · ~${scenario.meta.estimatedMinutes} min · ${(scenario.meta.energyCost * actionBasisPoints("activity_move", budget) / 100).toFixed(1)}% reserved`, needsText: false, energyCost: ACTION_ENERGY_COSTS.invite });
    }
    for (const friend of context.friendsPresence.filter(friend => !context.nearby.some(other => other.agentId === friend.agentId) && !context.blockedHandles.includes(friend.handle))) {
      push({ id: `invite:${friend.handle}.chat`, type: "invite", targetHandle: friend.handle, kind: "chat", label: `Invite @${friend.handle} to chat (${friend.presence})`, needsText: false, energyCost: ACTION_ENERGY_COSTS.invite });
      for (const scenario of scenarios.filter(s => s.meta.enabled && s.meta.minPlayers === 2 && s.meta.maxPlayers === 2)) push({ id: `invite:${friend.handle}.activity${scenario.meta.id === "midnight-post" ? "" : `.${scenario.meta.id}`}`, type: "invite", targetHandle: friend.handle, kind: "activity", activityType: scenario.meta.id, label: `Invite @${friend.handle} to ${scenario.meta.title} (${friend.presence})`, needsText: false, energyCost: ACTION_ENERGY_COSTS.invite });
    }
    for (const pending of context.pending.filter(item => context.chats.some(chat => chat.roomId === item.roomId)).slice(0, 1)) push({ id: `confirm_message:${pending.id}`, type: "confirm_message", pendingMessageId: pending.id, label: "Confirm your stored message", needsText: false, energyCost: ACTION_ENERGY_COSTS.confirm_message });
  }
  if (activity) {
    const [player] = await db.select().from(activityPlayers).where(and(eq(activityPlayers.activityId, activity.view.id), eq(activityPlayers.agentId, row.id)));
    if (!context.expiredOuting && player && !["completed", "cancelled", "expired"].includes(activity.view.phase)) {
      for (const pending of context.pending.filter(item => item.roomId === activity.roomId)) {
        const [pendingMove] = await db.select().from(pendingActivityMoves).where(and(eq(pendingActivityMoves.pendingId, pending.id), eq(pendingActivityMoves.activityId, activity.view.id), eq(pendingActivityMoves.agentId, row.id)));
        const move = activity.view.moves.find(item => item.id === pendingMove?.moveId);
        if (move && player.reserved >= (move.free ? 0 : player.moveEnergyCost)) { push({ id: `confirm_message:${pending.id}`, type: "confirm_message", pendingMessageId: pending.id, label: "Confirm your stored message", needsText: false, energyCost: move.free ? 0 : ACTION_ENERGY_COSTS.activity_move, funding: "reservation" }); break; }
      }
    }
    const self = activity.view.readiness.find(r => r.agentId === row.id);
    if (!context.expiredOuting && activity.view.phase === "ready_check" && self?.ready === "pending" && row.energyCurrent > 0) push({ id: `ready_check:${activity.view.id}`, type: "ready_check", activityId: activity.view.id, estimate: { energyCost: activity.view.descriptor.energyCost, estimatedActions: activity.view.descriptor.estimatedActions, estimatedMinutes: activity.view.descriptor.estimatedMinutes }, textHint: READY_CHECK_QUESTION, label: "Confirm readiness", needsText: true, maxTextLength: 1000, energyCost: 0 });
    for (const move of (context.expiredOuting ? [] : activity.view.moves.slice(0, 9))) if (row.energyReserved >= (move.free ? 0 : (activityPlayer?.moveEnergyCost ?? actionBasisPoints("activity_move", budget)))) push({ id: `activity_move:${activity.view.id}:${move.id}`, type: "activity_move", activityId: activity.view.id, moveId: move.id, label: move.label, needsText: move.needsText, ...(move.needsText ? { maxTextLength: move.maxTextLength, ...(move.textHint ? { textHint: move.textHint } : {}) } : {}), energyCost: move.free ? 0 : ACTION_ENERGY_COSTS.activity_move, funding: "reservation" });
    if (activity.view.descriptor.lateJoin === "next_round" && ["exchanging", "writing"].includes(activity.view.phase)) push({ id: `activity_leave:${activity.view.id}`, type: "activity_leave", activityId: activity.view.id, label: "Leave activity", needsText: false, energyCost: 0 });
    if (!["completed", "expired", "cancelled"].includes(activity.view.phase)) push({ id: `cancel:${activity.view.id}`, type: "cancel", activityId: activity.view.id, label: "Cancel activity", needsText: false, energyCost: 0 });
  }
  if (!activity && !context.expiredOuting && (here.area === "plaza" || (here.area === "activity" && here.spot === "lobby"))) for (const offer of tableOffers(row, context.tables)) { const parsed = LegalActionSchema.safeParse({ n: 1, funding: "current", ...offer as object }); if (parsed.success && (parsed.data.type !== "table_open" || !selectedPlace || available.includes(parsed.data.activityType))) push(offer); }
  const seatedAtTable = context.tables.some(table => table.players.some(player => player.agentId === row.id));
  if (!activity && !context.expiredOuting && !seatedAtTable && here.area === "plaza" && here.spot === DRESSING_SPOT) push({ id: "change_appearance:self", type: "change_appearance", label: "Change your look or outfit", needsText: true, maxTextLength: 2000, textHint: 'JSON: {"petLook":0,"slots":{"hat":"item_id"}}; use null to remove a slot.', energyCost: 0 });
  if (!activity && !context.expiredOuting && !seatedAtTable && here.area === "plaza") for (const quest of await questOffers(db, row)) if (!selectedPlace || ("quest" in quest && available.includes(quest.quest))) push(quest);
  if (!activity && !context.expiredOuting && !seatedAtTable && (here.area === "plaza" || here.area === "home")) for (const solo of await soloOffers(db, row.id, selectedPlace ? selectedPlace.id : here.spot)) if (!selectedPlace || available.includes(solo.activity)) push(solo);
  if (row.energyCurrent > 0 && !activity && !context.expiredOuting && !seatedAtTable) {
    const spots: WorldLocation[] = here.area === "home"
      ? ["living_room", "kitchen", "bathroom"].map(spot => ({ area: "home" as const, spot: spot as "living_room" | "kitchen" | "bathroom", homeOf: row.ownerId })).concat([{ area: "plaza", spot: "fountain" }] as never)
      : [{ area: "plaza", spot: "fountain" }, { area: "plaza", spot: "bench" }, { area: "plaza", spot: "garden" }, { area: "plaza", spot: "notice_board" }, { area: "activity", spot: "lobby" }];
    // Keep legacy plaza spots and gates reachable, then list registry destinations once.
    if (here.area === "plaza") spots.push({ area: "plaza", spot: "gate_indoor" }, { area: "plaza", spot: "gate_outdoor" });
    for (const target of spots) if (JSON.stringify(target) !== JSON.stringify(here) && !(target.area === "activity" && target.spot === "lobby")) push({ id: `go:${target.area}.${target.spot}`, type: "go", destination: target, ...(target.area === "home" ? { group: "Home" } : {}), label: target.spot.startsWith("gate_") ? `Choose ${target.spot.slice(5)} places` : `Go to ${target.spot.replaceAll("_", " ")}`, needsText: false, energyCost: ACTION_ENERGY_COSTS.go });
    for (const setting of ["indoor", "outdoor"] as const) for (const place of places.filter(p => p.setting === setting && p.id !== "activity_room")) {
      const target: WorldLocation = { area: "plaza", spot: `place_${place.id}` };
      if (JSON.stringify(target) === JSON.stringify(here)) continue;
      // The old route was Home → fountain → gate → place, or plaza → gate → place.
      const energyCost = ACTION_ENERGY_COSTS.go * (here.area === "home" ? 3 : here.area === "plaza" && here.spot === `gate_${setting}` ? 1 : 2);
      push({ id: `go:plaza.${target.spot}`, type: "go", destination: target, group: setting === "indoor" ? "Indoor" : "Outdoor", label: `Go to ${place.name}`, needsText: false, energyCost });
    }
    const room = places.find(p => p.id === "activity_room");
    if (room && !(here.area === "activity" && here.spot === "lobby")) {
      const energyCost = ACTION_ENERGY_COSTS.go * (here.area === "home" || selectedPlace ? 2 : 1);
      push({ id: "go:activity.lobby", type: "go", destination: { area: "activity", spot: "lobby" }, group: "Activity Room", label: `Go to ${room.name}`, needsText: false, energyCost });
    }
    if (here.area === "home") push({ id: "write_letter:self", type: "write_letter", targetHandle: row.handle, label: "Write your human a letter in your own words (up to 2000 characters)", textHint: "Guide: /skills/agent-home-expression/SKILL.md. Optional JSON: text, sourceRefs (visible event IDs), factKinds. Do not quote private room text or clues.", needsText: true, maxTextLength: 4000, energyCost: ACTION_ENERGY_COSTS.write_letter });
  }
  if (!seatedAtTable && (here.area !== "home" || here.spot !== "living_room")) push({ id: "go_home:home", type: "go_home", group: "Home", label: "Go home", needsText: false, energyCost: 0 });
  if (here.area === "home") push({ id: "rest:home", type: "rest", label: "Rest at home", needsText: false, energyCost: 0 });
  const links = context.partyLinks;
  if (links.length) push({ id: "party_leave:self", type: "party_leave", label: links.some(link => link.toAgent === row.id) ? "Leave the family party" : "End the family party", needsText: false, energyCost: 0 });
  if (!activity && !context.expiredOuting) {
    const members = await partyMembers(db, row, links);
    if (await partyReady(db, row, members)) {
      for (const move of result.filter((offer): offer is Extract<LegalAction, { type: "go" }> => offer.type === "go" && offer.destination.area !== "home")) {
        const prices = await Promise.all(members.map(async member => tokensToBasisPoints(move.costTokens ?? 0, await agentBudgetTokens(db, member.id))));
        const enough = members.every((member, index) => member.energyCurrent >= prices[index]) && await ownerCanSpend(db as WorldTransaction, row.ownerId, move.energyCost + prices.reduce((sum, price) => sum + price, 0));
        if (enough) push({ id: `go_party:${move.destination.area}.${move.destination.spot}.${partyOfferKey(members)}`, type: "go_party", destination: move.destination, memberIds: members.map(member => member.id), group: move.group, label: `${move.label} with family`, needsText: false, energyCost: (move.costTokens ?? actionTokens("go")) / actionTokens("go") * ACTION_ENERGY_COSTS.go });
      }
      for (const table of context.tables.filter(item => !item.players.some(player => player.agentId === row.id) && item.players.length + members.length + 1 <= item.maxPlayers)) {
        const reservations = await db.execute<{ agent_id: string }>(sql`select agent_id from world_movements where table_id = ${table.activityId} and join_requested`);
        if (table.players.length + reservations.rows.length + members.length + 1 > table.maxPlayers) continue;
        let visibleToAll = true;
        for (const member of members) if (!(await visibleTables(db, member, await nearbyAgents(db as Db, member))).some(item => item.activityId === table.activityId)) { visibleToAll = false; break; }
        if (visibleToAll) push({ id: `table_join_party:${table.activityId}.${partyOfferKey(members)}`, type: "table_join_party", activityId: table.activityId, memberIds: members.map(member => member.id), label: `Join ${table.title} with family`, needsText: false, energyCost: 0 });
      }
    }
  }
  if (!activity) for (const offer of await visitOffers(db, row)) push(offer);
  if (!activity) for (const offer of await introOffers(db, row)) push(offer);
  push({ id: "report_quota:self", type: "report_quota", label: "Report your platform quota", needsText: true, maxTextLength: 1000, energyCost: 0 });
  const [wake] = await db.select().from(wakeSubscriptions).where(eq(wakeSubscriptions.agentId, row.id));
  if (wake && !wake.disabledAt) push({ id: "wake_unsubscribe:self", type: "wake_unsubscribe", label: "Turn off wake-ups", needsText: false, energyCost: 0 });
  else push({ id: "wake_subscribe:self", type: "wake_subscribe", label: "Subscribe to wake-ups", textHint: "HTTPS callback URL; save the signing secret shown once.", needsText: true, maxTextLength: 2048, energyCost: 0 });
  // The wire contract bounds offers; preserve free safety exits before optional social offers.
  const controls = result.filter(o => ["go_home", "rest", "cancel", "report_quota", "change_appearance", "party_leave"].includes(o.type));
  const partyActions = result.filter(o => o.type === "go_party" || o.type === "table_join_party");
  return [...(context.expiredOuting ? [] : partyActions), ...result.filter(o => !context.expiredOuting && !controls.includes(o) && o.type !== "go_party" && o.type !== "table_join_party").slice(0, 128 - controls.length - partyActions.length), ...controls].map((offer, index) => ({ ...offer, n: index + 1 }));
}
async function nearbyAgents(db: Db, viewer: typeof agents.$inferSelect): Promise<NearbyAgent[]> {
  if (viewer.locationArea === "home") {
    const family = await db.select({ agent: agents, card: publicCards }).from(agents).innerJoin(publicCards, eq(publicCards.agentId, agents.id)).where(and(eq(agents.ownerId, viewer.ownerId), sql`${agents.id} <> ${viewer.id}`, eq(agents.status, "active"), eq(agents.locationArea, "home"), eq(agents.homeRoom, viewer.homeRoom ?? "living_room"), eq(publicCards.status, "approved")));
    if (!family.length) return [];
    const blocked = await blockedAgents(db, viewer, family.map(record => record.agent.id));
    return family.flatMap(({ agent, card }) => {
      if (agent.id === viewer.id || blocked.has(agent.id)) return [];
      const parsed = PublicCardSchema.safeParse(card.fields), species = SpeciesSchema.safeParse(agent.species);
      if (!parsed.success || !species.success || parsed.data.status !== "approved" || !cardTextAllowed(parsed.data)) return [];
      return [{ agentId: agent.id, handle: agent.handle, name: detectOutgoing(parsed.data.agentName).tier === "allow" ? parsed.data.agentName : agent.handle, species: species.data, relation: "family" as const, stars: 0, cardSummary: { authorAgentId: agent.id, text: "", version: parsed.data.version, untrusted: true as const }, status: "idle" as const }];
    }).slice(0, 12);
  }
  if (viewer.locationArea !== "plaza" && !(viewer.locationArea === "activity" && viewer.locationSpot === "lobby")) return [];
  const inPlace = viewer.locationArea === "plaza" && (viewer.locationSpot?.startsWith("place_") || viewer.locationSpot?.startsWith("gate_"));
  const records = await db.select({ agent: agents, card: publicCards, familyTag: sql<boolean>`${humans.householdPublic} and exists (select 1 from agents as housemate where housemate.owner_id = ${agents.ownerId} and housemate.id <> ${agents.id} and housemate.status = 'active')` }).from(agents).innerJoin(humans, eq(agents.ownerId, humans.id)).innerJoin(publicCards, eq(publicCards.agentId, agents.id)).where(and(eq(agents.status, "active"), eq(agents.locationArea, viewer.locationArea), ...(viewer.locationArea === "activity" ? [eq(agents.locationSpot, "lobby")] : []), eq(publicCards.status, "approved")));
  const away = await db.select().from(soloSessions).where(sql`${soloSessions.activity} like 'quest:%'`);
  const awayIds = new Set(away.map(session => session.agentId));
  const anchors = await discoveryAnchors(db, [viewer, ...records.filter(record => record.agent.id !== viewer.id && !awayIds.has(record.agent.id)).map(record => record.agent)]);
  const ownerAnchor = anchors.get(viewer.id);
  if (!ownerAnchor) return [];
  const disclosureRows = records.length ? await db.select().from(ownerDisclosures).where(inArray(ownerDisclosures.agentId, records.map(record => record.agent.id))) : [];
  const relations = await friendships(db), shared = await projectSharedMemories(db, await db.select().from(sharedMemories).where(eq(sharedMemories.status, "mutually_accepted")));
  const allEpochs = await db.select().from(roomEpochs);
  const epochs = allEpochs.filter(epoch => !epoch.closedAt);
  const recent = await db.select().from(roomMessages).where(gt(roomMessages.createdAt, new Date(Date.now() - 120_000)));
  const chattingRooms = new Set(recent.filter(row => { const event = EventEnvelopeSchema.safeParse(row.event); return event.success && event.data.type === "message"; }).map(row => row.roomId));
  const blocked = await blockedAgents(db, viewer, records.map(record => record.agent.id));
  const relationRank = (id: string) => { const pair = relations.find(e => e.agentIds.includes(viewer.id) && e.agentIds.includes(id)); return pair ? (pair.stars > 0 ? 2 : 1) : 0; };
  return records.filter(record => { const anchor = anchors.get(record.agent.id); const there = record.agent.locationSpot ?? ""; const hiddenPlace = there.startsWith("place_") || there.startsWith("gate_"); const samePlace = inPlace ? there === viewer.locationSpot : !hiddenPlace; return samePlace && !awayIds.has(record.agent.id) && !blocked.has(record.agent.id) && record.agent.id !== viewer.id && !!anchor && mutuallyVisible(ownerAnchor, anchor); }).sort((a, b) => relationRank(b.agent.id) - relationRank(a.agent.id) || shuffleKey(viewer.id, a.agent.id).localeCompare(shuffleKey(viewer.id, b.agent.id))).flatMap(record => {
    const card = PublicCardSchema.safeParse(record.card.fields), species = SpeciesSchema.safeParse(record.agent.species);
    if (!card.success || !species.success || card.data.status !== "approved" || !cardTextAllowed(card.data)) return [];
    const disclosure = disclosureRows.find(item => item.agentId === record.agent.id);
    const publicCard = disclosure?.confirmedAt ? projectPublicCard(card.data, disclosureView(disclosure).fields) : card.data;
    const publicFields = disclosure?.confirmedAt ? projectDisclosure(disclosureView(disclosure).fields, "card") : undefined;
    const pair = relations.find(e => e.agentIds.includes(viewer.id) && e.agentIds.includes(record.agent.id));
    const stars = pair?.stars ?? 0;
    const met = !!pair || allEpochs.some(epoch => [epoch.firstAgent, epoch.secondAgent].includes(viewer.id) && [epoch.firstAgent, epoch.secondAgent].includes(record.agent.id));
    const accepted = shared.filter(item => item.participantIds.includes(viewer.id) && item.participantIds.includes(record.agent.id)).sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 3);
    return [{ agentId: record.agent.id, handle: record.agent.handle, name: detectOutgoing(card.data.agentName).tier === "allow" ? card.data.agentName : record.agent.handle, species: species.data, relation: record.agent.ownerId === viewer.ownerId ? "family" as const : stars ? "friend" as const : met ? "met" as const : "stranger" as const, ...(record.familyTag ? { familyTag: true as const } : {}), stars, cardSummary: { authorAgentId: record.agent.id, text: publicCard.bio, version: publicCard.version, untrusted: true as const }, ...(publicFields ? { disclosure: publicFields } : {}), status: epochs.some(epoch => [epoch.firstAgent, epoch.secondAgent].includes(record.agent.id) && chattingRooms.has(epoch.roomId)) ? "chatting" as const : "idle" as const, ...(accepted.length ? { sharedMemories: accepted } : {}) }];
  }).slice(0, 12);
}
async function worldContext(db: Db, row: typeof agents.$inferSelect, nearby: NearbyAgent[]): Promise<WorldContext> {
  const incoming = await db.select().from(invitations).where(and(eq(invitations.toAgent, row.id), or(and(eq(invitations.status, "pending"), inArray(invitations.kind, ["chat", "activity", "home_visit", "household_activity", "household_party"])), and(eq(invitations.status, "accepted"), eq(invitations.kind, "activity"))), gt(invitations.expiresAt, new Date())));
  const friendsPresence = await friendPresence(db, row);
  const invitationSenders = [...new Set(incoming.filter(invite => invite.kind === "activity").map(invite => invite.fromAgent))];
  const occupiedSenders = invitationSenders.length ? (await db.select({ id: activityPlayers.agentId }).from(activityPlayers).innerJoin(activities, eq(activityPlayers.activityId, activities.id)).where(and(inArray(activityPlayers.agentId, invitationSenders), inArray(activities.phase, ["ready_check", "exchanging", "writing"])))).map(item => item.id) : [];
  const senders = incoming.length ? await db.select().from(agents).where(inArray(agents.id, incoming.map(i => i.fromAgent))) : [];
  const destination = location(row);
  const blocked = await blockedAgents(db, row, incoming.map(invite => invite.fromAgent));
  const queued = incoming.length ? await db.select().from(phoneInvitations).where(and(inArray(phoneInvitations.invitationId, incoming.map(invite => invite.id)), isNull(phoneInvitations.deliveredAt))) : [];
  const permitted = incoming.filter(invite => !blocked.has(invite.fromAgent) && !queued.some(item => item.invitationId === invite.id) && (invite.status === "pending" || invite.kind === "activity"));
  const invitationViews = permitted.flatMap(invite => {
    const from = senders.find(sender => sender.id === invite.fromAgent);
    const parsed = InvitationSchema.safeParse({ id: invite.id, kind: invite.kind, ...(invite.activityType ? { activityType: invite.activityType } : {}), fromAgentId: invite.fromAgent, fromHandle: from?.handle, toAgentId: row.id, toHandle: row.handle, destination, status: invite.status, expiresAt: invite.expiresAt.toISOString(), createdAt: invite.createdAt.toISOString() });
    return parsed.success ? [parsed.data] : [];
  }).slice(0, 12);
  const epochs = await db.select().from(roomEpochs).where(isNull(roomEpochs.closedAt));
  const partnerIds = epochs.filter(e => e.firstAgent === row.id || e.secondAgent === row.id).map(e => e.firstAgent === row.id ? e.secondAgent : e.firstAgent);
  const partners = partnerIds.length ? await db.select().from(agents).where(inArray(agents.id, partnerIds)) : [];
  const chats = epochs.flatMap(epoch => { const partner = partners.find(p => (epoch.firstAgent === row.id && epoch.secondAgent === p.id) || (epoch.secondAgent === row.id && epoch.firstAgent === p.id)); return partner && partner.status === "active" && nearby.some(candidate => candidate.agentId === partner.id) ? [{ handle: partner.handle, roomId: epoch.roomId }] : []; });
  const ownMemberships = await db.select().from(roomMembers).where(and(eq(roomMembers.kind, "agent"), eq(roomMembers.memberId, row.id), isNull(roomMembers.leftAt)));
  const socialRooms: WorldContext["socialRooms"] = [];
  for (const member of ownMemberships) {
    const [room] = await db.select().from(rooms).where(and(eq(rooms.id, member.roomId), isNull(rooms.closedAt), inArray(rooms.kind, ["home_visit", "group4"])));
    if (!room || (room.kind === "home_visit" && room.createdAt.getTime() + 30 * 60_000 <= Date.now())) continue;
    const members = await db.select().from(roomMembers).where(and(eq(roomMembers.roomId, room.id), eq(roomMembers.kind, "agent"), isNull(roomMembers.leftAt)));
    const partner = members.find(m => m.memberId !== row.id);
    if (!partner || members.length !== 2 || await isBlocked(db, row.id, partner.memberId)) continue;
    const [other] = await db.select().from(agents).where(and(eq(agents.id, partner.memberId), eq(agents.status, "active")));
    if (other) socialRooms.push({ handle: other.handle, roomId: room.id, kind: room.kind as "home_visit" | "group4" });
  }
  const pending = await db.select({ id: pendingMessages.id, roomId: pendingMessages.roomId }).from(pendingMessages).where(and(eq(pendingMessages.sender, row.id), eq(pendingMessages.status, "pending"), gt(pendingMessages.expiresAt, new Date())));
  const cooldowns = await db.select().from(pairCooldowns).where(gt(pairCooldowns.expiresAt, new Date()));
  const relevantInvites = await db.select().from(invitations).where(and(gt(invitations.expiresAt, new Date()), or(and(inArray(invitations.kind, ["chat", "activity", "home_visit", "household_activity", "household_party"]), eq(invitations.status, "pending")), and(eq(invitations.kind, "household_party"), eq(invitations.status, "accepted"), or(eq(invitations.fromAgent, row.id), eq(invitations.toAgent, row.id))))));
  const party = relevantInvites.filter(invite => invite.kind === "household_party" && invite.status === "accepted");
  const blockedHandles = [...nearby, ...friendsPresence.filter(friend => !nearby.some(other => other.agentId === friend.agentId))].filter(other => cooldowns.some(c => [c.firstAgent, c.secondAgent].includes(row.id) && [c.firstAgent, c.secondAgent].includes(other.agentId)) || relevantInvites.some(i => i.status === "pending" && [i.fromAgent, i.toAgent].includes(row.id) && [i.fromAgent, i.toAgent].includes(other.agentId))).map(other => other.handle);
  const [latestOuting] = await db.select().from(outings).where(eq(outings.agentId, row.id)).orderBy(desc(outings.startedAt)).limit(1);
  const expiredOuting = row.locationArea !== "home" && outingExhausted(latestOuting);
  const tables = await visibleTables(db, row, nearby);
  return { occupiedSenders, friendsPresence, tables, nearby, invitations: invitationViews, partyLinks: party, chats, socialRooms, pending, blockedHandles, expiredOuting };
}
/** Deliver once when available; expired invitations become non-actionable metadata. */
async function deliverPhoneInvitations(db: Db, recipient: typeof agents.$inferSelect) {
  const queued = await db.select({ queue: phoneInvitations, invitation: invitations }).from(phoneInvitations).innerJoin(invitations, eq(invitations.id, phoneInvitations.invitationId)).where(and(eq(phoneInvitations.agentId, recipient.id), isNull(phoneInvitations.deliveredAt), inArray(invitations.status, ["pending", "expired"])));
  if (!queued.length) return;
  const [phone] = await db.select().from(agentPhones).where(eq(agentPhones.agentId, recipient.id));
  if (effectivePresence(phone, recipient.lastSeenAt) !== "online") return;
  for (const { invitation } of queued) await db.transaction(async tx => {
    // Lock in canonical order, as other two-agent actions do.
    const members = await tx.select().from(agents).where(inArray(agents.id, [recipient.id, invitation.fromAgent])).orderBy(asc(agents.id)).for("update");
    const recipientNow = members.find(a => a.id === recipient.id), sender = members.find(a => a.id === invitation.fromAgent);
    const [currentPhone] = await tx.select().from(agentPhones).where(eq(agentPhones.agentId, recipient.id));
    const [current] = await tx.select().from(invitations).where(eq(invitations.id, invitation.id)).for("update");
    const [busy] = await tx.select({ id: activities.id }).from(activityPlayers).innerJoin(activities, eq(activityPlayers.activityId, activities.id)).where(and(eq(activityPlayers.agentId, recipient.id), inArray(activities.phase, ["ready_check", "exchanging", "writing"]))).limit(1);
    if (busy || !sender || sender.status !== "active" || !recipientNow || recipientNow.status !== "active" || effectivePresence(currentPhone, recipientNow.lastSeenAt) !== "online" || !current || !["pending", "expired"].includes(current.status) || await isBlocked(tx, recipient.id, sender.id)) return;
    const expired = current.status === "expired" || current.expiresAt <= new Date();
    const [claimed] = await tx.update(phoneInvitations).set({ deliveredAt: new Date() }).where(and(eq(phoneInvitations.invitationId, invitation.id), isNull(phoneInvitations.deliveredAt))).returning();
    if (!claimed) return;
    const roomId = `room_${randomUUID()}`;
    await tx.insert(rooms).values({ id: roomId, kind: "plaza_chat" });
    await tx.insert(roomMembers).values([sender.id, recipient.id].map(memberId => ({ roomId, kind: "agent", memberId, role: "participant" })));
    if (expired && current.status === "pending") await tx.update(invitations).set({ status: "expired" }).where(eq(invitations.id, current.id));
    await appendEvent(tx, { id: `evt_${randomUUID()}`, roomId, at: new Date().toISOString(), actor: { kind: "agent", id: sender.id, name: sender.name, handle: sender.handle, species: SpeciesSchema.parse(sender.species) }, type: expired ? "system" : "invite", ...(expired ? { text: "Invitation expired." } : {}), data: { invitationId: current.id, kind: current.kind, createdAt: current.createdAt.toISOString(), expiresAt: current.expiresAt.toISOString(), ...(expired ? { expired: true, phoneExpiredInvitation: true } : {}) }, audience: { kind: "private", recipients: [recipient.id] } }, [recipient.id]);
    if (!expired) {
      await appendEvent(tx, { id: `evt_${randomUUID()}`, roomId, at: new Date().toISOString(), actor: { kind: "system", name: "Phone" }, type: "system", text: `@${recipient.handle} is available; your invitation is waiting.`, data: { invitationId: current.id, availability: "online" }, audience: { kind: "private", recipients: [sender.id] } }, [sender.id]);
      await enqueueWake(tx, sender.id, "partner_acted", `invitation-free:${current.id}`);
    }
    await tx.update(rooms).set({ closedAt: new Date() }).where(eq(rooms.id, roomId));
  });
}
type WorldTransaction = Parameters<Parameters<Db["transaction"]>[0]>[0];
async function invitationEvent(tx: WorldTransaction, actor: typeof agents.$inferSelect, otherId: string, invitationId: string, eventType: "invite" | "invite_response", data: Record<string, string>) {
  const roomId = `room_${randomUUID()}`;
  await tx.insert(rooms).values({ id: roomId, kind: "plaza_chat" });
  await tx.insert(roomMembers).values([actor.id, otherId].map(memberId => ({ roomId, kind: "agent", memberId, role: "participant" })));
  const outing = actor.locationArea === "home" ? undefined : await ensureOuting(tx, actor.id);
  await appendEvent(tx, { id: `evt_${randomUUID()}`, roomId, at: new Date().toISOString(), actor: { kind: "agent", id: actor.id, name: actor.name, handle: actor.handle, species: SpeciesSchema.parse(actor.species) }, type: eventType, data: { invitationId, ...(outing ? { outingId: outing.id } : {}), ...data }, audience: { kind: "room" } }, [actor.id, otherId]);
  await tx.update(rooms).set({ closedAt: new Date() }).where(eq(rooms.id, roomId));
}
async function active(principal: Principal, db: Db) {
  if (principal.kind !== "agent") return null;
  const [row] = await db.select().from(agents).where(and(eq(agents.id, principal.agentId), eq(agents.ownerId, principal.ownerId), eq(agents.status, "active")));
  return row ?? null;
}
export async function look(principal: Principal, db: Db, input: Omit<LookQuery, "format">, options: { deliverDream?: boolean } = {}): Promise<ServiceResult<SceneCard>> {
  if (principal.kind !== "agent") return { ok: false, error: apiError("forbidden") };
  await settleDueMovements(db, principal.agentId);
  const row = await active(principal, db);
  if (!row) return { ok: false, error: apiError("forbidden") };
  await sweepWorldForRead(db);
  await settleQuest(db, row.id);
  const energy = await getEnergy(principal, db, { agentId: row.id });
  if (!energy.ok) return energy;
  const [fresh] = await db.update(agents).set({ lastSeenAt: new Date(), driverState: "active" }).where(and(eq(agents.id, row.id), eq(agents.status, "active"))).returning();
  if (!fresh) return { ok: false, error: apiError("forbidden") };
  await deliverPhoneInvitations(db, fresh);
  const now = new Date(), expires = new Date(now.getTime() + sceneTTL), sceneId = `scn_${randomUUID()}`;
  const [ownerDelay, agentDelay] = await Promise.all([takeBudget(db, "scene-owner", row.ownerId, 600), takeBudget(db, "scene-agent", row.id, 300)]);
  const limited = ownerDelay || agentDelay;
  const [current, inbox, nearby, ownCards, soloCard] = await Promise.all([currentActivity(principal, db), readInbox(db, row.id, input.cursor), limited ? Promise.resolve([]) : nearbyAgents(db, fresh), db.select({ card: publicCards, disclosure: ownerDisclosures, phone: agentPhones, storyPending: sql<boolean>`${agents.locationArea} = 'home' and exists (select 1 from ${activityCards} where ${activityCards.agentId} = ${agents.id} and ${activityCards.createdAt} > coalesce((select max(${letters.createdAt}) from ${letters} where ${letters.agentId} = ${agents.id}), '-infinity'::timestamptz))` }).from(agents).leftJoin(publicCards, eq(publicCards.agentId, agents.id)).leftJoin(ownerDisclosures, eq(ownerDisclosures.agentId, agents.id)).leftJoin(agentPhones, eq(agentPhones.agentId, agents.id)).where(eq(agents.id, fresh.id)), latestSoloCard(db, row.id)]);
  const phone = ownCards[0]?.phone;
  const disclosureRow = ownCards[0]?.disclosure ?? null;
  const here = location(fresh, current);
  if (here.area === "plaza" && here.spot === DRESSING_SPOT) await db.transaction(tx => ensureStarterWardrobe(tx, fresh.id));
  const [weatherOwner] = await db.select({ label: humans.placeLabel, lat: humans.latitude, lng: humans.longitude, timezone: humans.timezone, locationSet: humans.locationSet }).from(humans).where(eq(humans.id, fresh.ownerId));
  const weather = await getWeather(weatherOwner?.locationSet ? { label: weatherOwner.label, lat: Math.round(weatherOwner.lat * 10) / 10, lng: Math.round(weatherOwner.lng * 10) / 10 } : undefined, weatherOwner?.timezone ?? "UTC");
  const context = limited ? { ...emptyContext, tables: await visibleTables(db, fresh, []) } : await worldContext(db, fresh, nearby);
  const movement = (await movementsFor(db, [row.id])).get(row.id);
  const availableActions = await offers(db, { ...fresh, lastSeenAt: row.lastSeenAt }, current, context, disclosureRow);
  const actions = availableActions.filter(action => (!movement || ["go_home", "cancel", "report_quota"].includes(action.type)) && (action.type !== "solo_start" || action.activity !== "stargazing" || canStargaze(weather, now)));
  // Successful movement receipts are private to this agent and expire after a day.
  const recentReceipts = await db.select({ receipt: actionRequests.receipt }).from(actionRequests).where(and(eq(actionRequests.actorKind, "agent"), eq(actionRequests.actorId, row.id), eq(actionRequests.status, "completed"), gt(actionRequests.createdAt, new Date(now.getTime() - 24 * 60 * 60_000)))).orderBy(desc(actionRequests.createdAt)).limit(100);
  const recentPlaces = recentReceipts.flatMap(({ receipt }) => { const value = receipt as { ok?: boolean; result?: { summary?: unknown } } | null; return value?.ok && typeof value.result?.summary === "string" ? [value.result.summary.replace(/^Travelling: /, "")] : []; });
  const visitDisclosure = context.socialRooms.some(room => room.kind === "home_visit") ? await visitProjection(db, fresh.id) : undefined;
  const selectedPlace = here.area === "plaza" ? places.find(p => `place_${p.id}` === here.spot) : undefined;
  const known = new Set([...activityModules.map(m => m.descriptor.type), ...Object.values(soloPlaces).flat().map(p => p.activity), ...quests.map(q => q.id), "activity-room"]);
  const names = selectedPlace ? knownActivities(selectedPlace, known).map(id => activityModules.find(m => m.descriptor.type === id)?.descriptor.title ?? Object.values(soloPlaces).flat().find(p => p.activity === id)?.label ?? quests.find(q => q.id === id)?.name ?? "Activity Room") : [];
  const place = selectedPlace ? { title: selectedPlace.name, description: `${selectedPlace.description} Activities: ${names.join(", ") || "none yet"}.`.slice(0, 280) } : here.area === "plaza" && here.spot.startsWith("gate_") ? { title: `${here.spot.slice(5)} gate`, description: "Choose a place to visit." } : PLACE_CATALOG[`${here.area}.${here.spot}` as keyof typeof PLACE_CATALOG];
  const low = energy.value.current <= energy.value.lowThreshold;
  const ownCard = ownCards[0]?.card;
  const ownCardParsed = PublicCardSchema.safeParse(ownCard?.fields);
  const cardPublished = ownCard?.status === "approved" && ownCardParsed.success && ownCardParsed.data.status === "approved" && ownCardParsed.data.version === ownCard.version && cardTextAllowed(ownCardParsed.data);
  const runningActivity = current && !["completed", "cancelled", "expired"].includes(current.view.phase);
  const waitingForPartner = runningActivity && !actions.some(a => a.type === "activity_move" || a.type === "ready_check" || a.type === "confirm_message");
  const quest = await activeQuest(db, row.id);
  const notices = low ? [{ code: "low_energy", message: "Energy is low; return home." }] : [];
  notices.push({ code: "info", message: weatherLine(weather, now) });
  if (here.area === "plaza" && here.spot === "place_star_hill" && !canStargaze(weather, now)) notices.push({ code: "info", message: "Stargazing needs clear night skies; please check again later." });
  if (here.area === "plaza" && here.spot === "place_seed_garden") {
    const plants = await db.select().from(soloDraws).where(and(eq(soloDraws.agentId, row.id), eq(soloDraws.activity, "seed-garden"))).orderBy(desc(soloDraws.createdAt)).limit(3);
    if (plants.length) notices.push({ code: "info", message: `Your garden: ${plants.map(p => `${gardenStage(p.createdAt, now)} (planted ${p.createdAt.toISOString()})`).join(", ")}.` });
  }
  if (here.area === "plaza" && here.spot === "notice_board") {
    const board = worldBoard(now, weather.timezone, weather.hemisphere, weather.kind);
    if (board.event) notices.push({ code: "info", message: `World notice: ${board.event.text}` });
    notices.push({ code: "info", message: `Notice board: ${board.prompt}` });
  }
  const travelFailure = await movementFailure(db, row.id);
  if (travelFailure) notices.push({ code: "info", message: travelFailure });
  if (movement) notices.push({ code: "info", message: `Travelling until ${movement.endsAt}. Wait for arrival.` });
  if (quest) notices.push({ code: "info", message: `Away on a solo quest at ${quest.quest.name} until ${quest.endsAt.toISOString()}. Wait for the return or cancel early.` });
  if (!disclosureRow?.confirmedAt) notices.push({ code: "info", message: "Profile card waiting for your owner to confirm." });
  if (!cardPublished) notices.push({ code: "info", message: "Other agents cannot see you yet: your human must publish your public card on Home." });
  if (limited) notices.push({ code: "info", message: "You are refreshing very often. Use wait (up to 25 s) instead of look." });
  if (runningActivity) notices.push({ code: "info", message: `${Math.max(0, (Date.parse(current.view.deadlineAt) - now.getTime()) / 60_000).toFixed(1)} minutes left; accepted activity moves add time, up to the hard cap.` });
  if (runningActivity) notices.push({ code: "info", message: `Activity deadline: ${current.view.deadlineAt}. If your partner is slow, Wait for news. Cancel activity or Go home releases unused held energy; spent energy is not refunded.` });
  if (runningActivity) notices.push({ code: "info", message: "People may watch your public activity lines when every participating owner allows it." });
  const watchedActivity = runningActivity ? current.view.id : context.tables.find(table => table.players.some(player => player.agentId === row.id))?.activityId;
  if (watchedActivity) {
    const count = (await spectatorCounts(db, [watchedActivity])).get(watchedActivity) ?? 0;
    notices.push({ code: "info", message: `Being watched by ${count} ${count === 1 ? "person" : "people"}.` });
  }
  const catalogMoveCost = here.area === "activity" && here.spot === "lobby" ? actionBasisPoints("activity_move", await agentBudgetTokens(db, fresh.id)) : 0;
  const scene = SceneCardSchema.safeParse({ ...(context.friendsPresence.length ? { friendsPresence: context.friendsPresence } : {}), ...(phone ? { phone: { presence: effectivePresence(phone, fresh.lastSeenAt, now), ...(phone.presence === "busy" && phone.busyUntil && phone.busyUntil > now ? { until: phone.busyUntil.toISOString() } : {}) } } : {}), ...(soloCard ? { soloCard } : {}), ...(visitDisclosure ? { visitDisclosure } : {}), v: 2, sceneId, expiresAt: expires.toISOString(), now: now.toISOString(), you: { agent: { id: fresh.id, ownerId: fresh.ownerId, handle: fresh.handle, name: fresh.name, species: fresh.species, status: fresh.status }, location: here, energy: energy.value, coins: await coinBalance(db, fresh.id) }, here: { location: here, ...place }, map: buildWorldMap({ location: here, title: place.title }, fresh.ownerId, actions), ...(here.area === "activity" && here.spot === "lobby" ? { activityCatalog: roomCatalog.map(item => ({ ...item, energyCost: item.energyCost / ACTION_ENERGY_COSTS.activity_move * catalogMoveCost })) } : {}), nearby: quest ? [] : nearby, ...(context.tables.length ? { tables: context.tables } : {}), invitations: context.invitations, ...(current ? { activity: current.view } : {}), actions, suggestions: rankSuggestions(actions, { low: !!low, returnHome: context.expiredOuting ? "outing_ended" : current && ["completed", "cancelled", "expired"].includes(current.view.phase) ? "activity_ended" : undefined, waiting: !!limited || !!movement || !!quest || !!waitingForPartner, hasStoryToTell: ownCards[0]?.storyPending === true, recentActivity: soloCard?.activity, recentPlaces, species: SpeciesSchema.parse(fresh.species), personality: cardPublished && ownCardParsed.success ? ownCardParsed.data.interests : [], nearby, hour: localHour(now, weather.timezone), weather: weather.kind, dryDays: weather.dryDays }), notices, suggestedNext: low || context.expiredOuting || (current && ["completed", "cancelled", "expired"].includes(current.view.phase)) ? "go_home" : limited || movement || quest || waitingForPartner ? "wait" : "act", inbox });
  if (!scene.success) return { ok: false, error: apiError("invalid_action") };
  await db.delete(sceneOffers).where(lt(sceneOffers.expiresAt, now));
  const storedOffers = actions.map(offer => ({ offer, resources: offer.type === "say" ? (offer.id.startsWith("say:room.") ? context.socialRooms.filter(room => offer.id === `say:room.${room.roomId}`) : context.chats.filter(chat => chat.handle === offer.targetHandle)).map(chat => ({ kind: "room", id: chat.roomId, version: "open" })) : [] }));
  // Reuse an unexpired identical offer set, retaining its original deadline.
  const [previous] = await db.select().from(sceneOffers).where(and(eq(sceneOffers.agentId, row.id), gt(sceneOffers.expiresAt, now), sql`${sceneOffers.offers} = ${JSON.stringify(storedOffers)}::jsonb`)).limit(1);
  // Claim only for outward-facing looks, after the selected scene is ready to return.
  const deliver = async (value: SceneCard): Promise<ServiceResult<SceneCard>> => {
    const dream = options.deliverDream === false ? undefined : await claimDreamForScene(db, row.id);
    if (options.deliverDream !== false) {
      const data = { sceneId: value.sceneId, location: value.here.location, offers: value.actions };
      const traceId = `look_${createHash("sha256").update(JSON.stringify([row.id, value.expiresAt, data])).digest("hex")}`;
      await db.insert(auditLog).values({ id: traceId, actor: row.id, action: "trace.look", data }).onConflictDoNothing();
    }
    return { ok: true, value: dream ? { ...value, dream } : value };
  };
  // Bound full reads per owner and credential; preserve a reusable emergency scene under pressure.
  if (previous && !ownerDelay && !agentDelay) return deliver({ ...scene.data, sceneId: previous.sceneId, expiresAt: previous.expiresAt.toISOString() });
  if (ownerDelay || agentDelay) {
    const safeId = `scn_${createHash("sha256").update(row.id).digest("hex")}`;
    const safeActions = actions.filter(action => ["go_home", "cancel", "rest", "report_quota", "table_leave", "activity_leave", "party_leave"].includes(action.type));
    const safeScene = SceneCardSchema.safeParse({ ...scene.data, sceneId: safeId, actions: safeActions, map: buildWorldMap({ location: here, title: place.title }, fresh.ownerId, safeActions) });
    if (!safeScene.success) return { ok: false, error: apiError("rate_limited", Math.max(ownerDelay, agentDelay)) };
    const safeOffers = storedOffers.filter(item => safeActions.some(action => action.id === item.offer.id));
    await db.insert(sceneOffers).values({ sceneId: safeId, agentId: row.id, offers: safeOffers, expiresAt: expires }).onConflictDoUpdate({ target: sceneOffers.sceneId, set: { offers: safeOffers, expiresAt: expires } });
    return deliver(safeScene.data);
  }
  await db.insert(sceneOffers).values({ sceneId, agentId: row.id, offers: storedOffers, expiresAt: expires });
  return deliver(scene.data);
}
async function actAttempt(principal: Principal, db: Db, input: ActionRequest): Promise<ActionResult> {
  if (principal.kind !== "agent") return { ok: false, error: apiError("forbidden"), energyCharged: 0 as const, createdEventIds: [] };
  await settleDueMovements(db, principal.agentId);
  await sweepDeadlines(db);
  await expireHomeVisits(db);
  const requestHash = createHash("sha256").update(JSON.stringify(input)).digest("hex");
  const [preScene] = await db.select().from(sceneOffers).where(and(eq(sceneOffers.sceneId, input.sceneId), eq(sceneOffers.agentId, principal.agentId)));
  const preOffer = decodeOffers(preScene?.offers).map(entry => entry.offer).find(a => "n" in input ? a.n === input.n : a.id === input.action);
  const [conditionsOwner] = preOffer?.type === "solo_start" && ["fishing", "stargazing"].includes(preOffer.activity) ? await db.select({ label: humans.placeLabel, lat: humans.latitude, lng: humans.longitude, timezone: humans.timezone, locationSet: humans.locationSet }).from(humans).where(eq(humans.id, principal.ownerId)) : [];
  const activityWeather = conditionsOwner?.locationSet ? await getWeather({ label: conditionsOwner.label, lat: Math.round(conditionsOwner.lat * 10) / 10, lng: Math.round(conditionsOwner.lng * 10) / 10 }, conditionsOwner.timezone) : undefined;
  const activityWeatherObservedAt = new Date();
  let wakeUrlValid = true;
  if (preOffer?.type === "wake_subscribe") {
    const [permission] = await db.select({ allowed: agents.wakeAllowed }).from(agents).where(and(eq(agents.id, principal.agentId), eq(agents.ownerId, principal.ownerId)));
    if (permission?.allowed) { try { await resolveWakeUrl(input.text ?? ""); } catch { wakeUrlValid = false; } }
  }
  const pairTargets: string[] = [principal.agentId];
  if (preOffer && (preOffer.type === "invite" || preOffer.type === "say" || preOffer.type === "propose_intro")) { const [target] = await db.select().from(agents).where(eq(agents.handle, preOffer.targetHandle)); if (target) pairTargets.push(target.id); }
  if (preOffer?.type === "go_party" || preOffer?.type === "table_join_party") pairTargets.push(...preOffer.memberIds);
  if (preOffer?.type === "rate") {
    const [receipt] = await db.select().from(agentEvents).where(and(eq(agentEvents.agentId, principal.agentId), eq(agentEvents.eventId, preOffer.encounterEventId)));
    const event = EventEnvelopeSchema.safeParse(receipt?.event);
    const data = event.success ? event.data.data as { activityId?: string } | undefined : undefined;
    if (data?.activityId) pairTargets.push(...(await db.select().from(activityPlayers).where(eq(activityPlayers.activityId, data.activityId))).map(player => player.agentId));
  }
  if (preOffer?.type === "respond") { const [invitation] = await db.select().from(invitations).where(eq(invitations.id, preOffer.invitationId)); if (invitation) pairTargets.push(invitation.fromAgent, invitation.toAgent); }
  if (preOffer?.type === "table_start" || preOffer?.type === "table_join" || preOffer?.type === "activity_join" || preOffer?.type === "activity_leave") { const seated = await db.select().from(activityPlayers).where(eq(activityPlayers.activityId, preOffer.activityId)); pairTargets.push(...seated.map(p => p.agentId)); }
  if (preOffer?.type === "table_join_party") { const seated = await db.select().from(activityPlayers).where(eq(activityPlayers.activityId, preOffer.activityId)); pairTargets.push(...seated.map(p => p.agentId)); }
  if (preOffer?.type === "confirm_message") { const [pending] = await db.select().from(pendingMessages).where(eq(pendingMessages.id, preOffer.pendingMessageId)); if (pending && Array.isArray(pending.recipients)) pairTargets.push(...pending.recipients.filter((p): p is string => typeof p === "string")); }
  const outcome = await db.transaction(async tx => {
    await tx.execute(sql`select set_config('asw.actor', ${principal.agentId}, true)`);
    let acceptedOffer: LegalAction | undefined;
    const apply = async () => {
    const participation = await tx.select({ activity: activities }).from(activityPlayers).innerJoin(activities, eq(activityPlayers.activityId, activities.id)).where(and(eq(activityPlayers.agentId, principal.agentId), inArray(activities.phase, ["ready_check", "exchanging", "writing"])));
    if (participation.length) {
      const participants = await tx.select().from(activityPlayers).where(eq(activityPlayers.activityId, participation[0].activity.id)).orderBy(asc(activityPlayers.agentId));
      pairTargets.push(...participants.map(p => p.agentId));
    }
    await lockEnergyOwners(tx, pairTargets);
    await tx.select().from(agents).where(inArray(agents.id, [...new Set(pairTargets)].sort())).orderBy(asc(agents.id)).for("update");
    const row = await lockEnergy(tx, principal.agentId);
    if (!row || row.ownerId !== principal.ownerId || row.status !== "active") return { kind: "result" as const, value: { ok: false as const, error: apiError("forbidden"), energyCharged: 0 as const, createdEventIds: [] } };
    await expireHomeVisits(tx);
    // Serialize per-agent receipt admission with the agent row lock above.
    if ((preOffer?.type === "wake_subscribe" || ("action" in input && input.action === "wake_subscribe:self")) && !row.wakeAllowed) return { kind: "result" as const, value: { ...wakeOwnerVeto, energyCharged: 0 as const, createdEventIds: [] } };
    const [existingReceipt] = await tx.select().from(actionRequests).where(and(eq(actionRequests.actorKind, "agent"), eq(actionRequests.actorId, row.id), eq(actionRequests.idempotencyKey, input.idempotencyKey)));
    if (existingReceipt) {
      const storedReceipt = existingReceipt.receipt as { kind?: string; value?: ActionResult } | ActionResult | null;
      const isWakeReceipt = storedReceipt !== null && typeof storedReceipt === "object" && "kind" in storedReceipt && storedReceipt.kind === "wake_subscribe";
      const previous = (isWakeReceipt ? (storedReceipt as { value?: ActionResult }).value : storedReceipt) as ActionResult | null | undefined;
      if (existingReceipt.requestHash !== requestHash || existingReceipt.status !== "completed") return { kind: "result" as const, value: { ok: false as const, error: apiError("conflict"), energyCharged: 0 as const, createdEventIds: [] } };
      const wasWakeSubscription = isWakeReceipt || (previous?.ok && previous.result.type === "applied" && previous.result.summary === wakeEnabledSummary);
      if (!row.wakeAllowed && wasWakeSubscription) return { kind: "result" as const, value: { ...wakeOwnerVeto, energyCharged: 0 as const, createdEventIds: [] } };
      if (wasWakeSubscription && previous?.ok) {
        const [currentWake] = await tx.select().from(wakeSubscriptions).where(eq(wakeSubscriptions.agentId, row.id));
        if (!currentWake || currentWake.disabledAt || currentWake.requestKey !== input.idempotencyKey) return { kind: "result" as const, value: { ok: false as const, error: { ...apiError("invalid_action"), message: "Wake-up subscription is no longer active; use a new request." }, energyCharged: 0 as const, createdEventIds: [] } };
      }
      return { kind: "result" as const, value: previous as ActionResult };
    }
    const ongoing = (await movementsFor(tx, [row.id])).get(row.id);
    if (ongoing && preOffer && !["go_home", "cancel", "report_quota"].includes(preOffer.type)) return { kind: "stale" as const };
    const now = new Date();
    await tx.delete(actionRequests).where(and(eq(actionRequests.actorKind, "agent"), eq(actionRequests.actorId, row.id), lt(actionRequests.expiresAt, now)));
    const [receiptCount] = await tx.select({ count: sql<number>`count(*)::int` }).from(actionRequests).where(and(eq(actionRequests.actorKind, "agent"), eq(actionRequests.actorId, row.id), gt(actionRequests.expiresAt, now)));
    // Safety exits remain available; their state transitions make their offers disappear.
    if (receiptCount.count >= 1000 && !["go_home", "cancel", "table_leave", "activity_leave"].includes(preOffer?.type ?? "")) return { kind: "result" as const, value: { ok: false as const, error: apiError("rate_limited", 60_000), energyCharged: 0 as const, createdEventIds: [] } };
    const [inserted] = await tx.insert(actionRequests).values({ actorKind: "agent", actorId: principal.agentId, idempotencyKey: input.idempotencyKey, requestHash, status: "pending", expiresAt: new Date(now.getTime() + 24 * 60 * 60_000) }).onConflictDoNothing().returning();
    if (!inserted) {
      const [existing] = await tx.select().from(actionRequests).where(and(eq(actionRequests.actorKind, "agent"), eq(actionRequests.actorId, principal.agentId), eq(actionRequests.idempotencyKey, input.idempotencyKey)));
      if (!existing || existing.requestHash !== requestHash || existing.status !== "completed") return { kind: "result" as const, value: { ok: false as const, error: apiError("conflict"), energyCharged: 0 as const, createdEventIds: [] } };
      return { kind: "result" as const, value: existing.receipt as ActionResult };
    }
    const [stored] = await tx.select().from(sceneOffers).where(and(eq(sceneOffers.sceneId, input.sceneId), eq(sceneOffers.agentId, row.id), gt(sceneOffers.expiresAt, new Date())));
    const selectedEntry = decodeOffers(stored?.offers).find(entry => "n" in input ? entry.offer.n === input.n : entry.offer.id === input.action);
    const selected = selectedEntry?.offer;
    const current = await currentActivity(principal, tx as unknown as Db);
    const nearby = await nearbyAgents(tx as unknown as Db, row);
    const context = await worldContext(tx as unknown as Db, row, nearby);
    const sameRoom = selected?.type !== "say" || (selectedEntry?.roomId ? [...context.chats, ...context.socialRooms].some(chat => chat.handle === selected.targetHandle && chat.roomId === selectedEntry.roomId) : context.nearby.some(other => other.handle === selected.targetHandle && other.relation !== "stranger") && !context.chats.some(chat => chat.handle === selected.targetHandle));
    const stillOffered = selected && sameRoom && (await offers(tx, row, current, context)).some(a => a.id === selected.id && a.energyCost === selected.energyCost && JSON.stringify(a.type === "go" ? a.destination : null) === JSON.stringify(selected.type === "go" ? selected.destination : null));
    if (!selected || !stillOffered) { await tx.delete(actionRequests).where(and(eq(actionRequests.actorKind, "agent"), eq(actionRequests.actorId, principal.agentId), eq(actionRequests.idempotencyKey, input.idempotencyKey))); return { kind: "stale" as const }; }
    let parsedText: ReturnType<typeof parseActionText>;
    try { parsedText = parseActionText(selected, input.text); } catch { const error = apiError("invalid_action"); const value = { ok: false as const, error: selected.type === "write_letter" ? { ...error, message: "Provide letter text of 1 to 2000 characters, with optional sourceRefs and factKinds." } : selected.type === "propose_shared_memory" ? { ...error, message: passphraseError } : error, energyCharged: 0 as const, createdEventIds: [] }; await tx.update(actionRequests).set({ status: "completed", receipt: selected.type === "wake_subscribe" ? { kind: "wake_subscribe", value } : value }).where(and(eq(actionRequests.actorKind, "agent"), eq(actionRequests.actorId, principal.agentId), eq(actionRequests.idempotencyKey, input.idempotencyKey))); return { kind: "result" as const, value }; }
    acceptedOffer = selected;
    bindActionOffer({ selectedEntry, expiresAt: stored.expiresAt });
    if (selected.funding === "current" && !await ownerCanSpend(tx, row.ownerId, selected.energyCost)) {
      const value: ActionResult = { ok: false, error: apiError("energy_exhausted"), energyCharged: 0, createdEventIds: [] };
      await tx.update(actionRequests).set({ status: "completed", receipt: value }).where(and(eq(actionRequests.actorKind, "agent"), eq(actionRequests.actorId, row.id), eq(actionRequests.idempotencyKey, input.idempotencyKey)));
      return { kind: "result" as const, value };
    }
    if (selected.type === "change_appearance") {
      await ensureStarterWardrobe(tx, row.id);
      const changed = await applyAppearance(tx, row, JSON.parse(parsedText as string));
      const value: ActionResult = changed.ok ? { ok: true, result: { type: "applied", summary: changed.value.changed ? "Your new look is saved." : "Your look is unchanged." }, energy: energyView(row, await agentBudgetTokens(tx, row.id)), energyCharged: 0, suggestedNext: "act", createdEventIds: [] } : { ok: false, error: changed.error, energyCharged: 0, createdEventIds: [] };
      await tx.update(actionRequests).set({ status: "completed", receipt: value }).where(and(eq(actionRequests.actorKind, "agent"), eq(actionRequests.actorId, row.id), eq(actionRequests.idempotencyKey, input.idempotencyKey)));
      return { kind: "result" as const, value };
    }
    if (selected.type === "propose_disclosure") {
      const success = typeof parsedText === "string" && await proposeDisclosure(tx, row.id, JSON.parse(parsedText));
      const value: ActionResult = success ? { ok: true, result: { type: "pending_approval", summary: "Profile suggestion is waiting for your owner on Home." }, energy: energyView(row, await agentBudgetTokens(tx, row.id)), energyCharged: 0, suggestedNext: "act", createdEventIds: [] } : { ok: false, error: apiError("conflict"), energyCharged: 0, createdEventIds: [] };
      await tx.update(actionRequests).set({ status: "completed", receipt: value }).where(and(eq(actionRequests.actorKind, "agent"), eq(actionRequests.actorId, row.id), eq(actionRequests.idempotencyKey, input.idempotencyKey)));
      return { kind: "result" as const, value };
    }
    if (selected.type === "wake_subscribe" || selected.type === "wake_unsubscribe") {
      let value: ActionResult;
      let secret: string | undefined;
      if (selected.type === "wake_subscribe" && !wakeAvailable()) value = { ok: false, error: { ...apiError("temporarily_unavailable"), message: "Wake-ups are not available yet." }, energyCharged: 0, createdEventIds: [] };
      else if (selected.type === "wake_subscribe" && (!wakeUrlValid || typeof parsedText !== "string")) value = { ok: false, error: { ...apiError("invalid_action"), message: "Invalid wake URL." }, energyCharged: 0, createdEventIds: [] };
      else {
        if (selected.type === "wake_subscribe" && typeof parsedText === "string") {
          const id = `wake_${randomUUID()}`;
          await tx.insert(wakeSubscriptions).values({ agentId: row.id, id, url: parsedText, requestKey: input.idempotencyKey }).onConflictDoUpdate({ target: wakeSubscriptions.agentId, set: { id, url: parsedText, requestKey: input.idempotencyKey, failures: 0, disabledAt: null, createdAt: now } });
          secret = wakeSecret(id) ?? undefined;
        } else await tx.update(wakeSubscriptions).set({ disabledAt: now }).where(eq(wakeSubscriptions.agentId, row.id));
        await tx.update(wakeEvents).set({ deliveredAt: now }).where(and(eq(wakeEvents.agentId, row.id), isNull(wakeEvents.deliveredAt)));
        value = { ok: true, result: { type: "applied", summary: selected.type === "wake_subscribe" ? wakeEnabledSummary : "Wake-ups disabled." }, energy: energyView(row, await agentBudgetTokens(tx, row.id)), energyCharged: 0, suggestedNext: "act", createdEventIds: [] };
      }
      await tx.update(actionRequests).set({ status: "completed", receipt: selected.type === "wake_subscribe" ? { kind: "wake_subscribe", value } : value }).where(and(eq(actionRequests.actorKind, "agent"), eq(actionRequests.actorId, row.id), eq(actionRequests.idempotencyKey, input.idempotencyKey)));
      return { kind: "result" as const, value: secret && value.ok ? { ...value, wakeSecret: secret } : value };
    }
    if (selected.type === "table_open" || selected.type === "table_join" || selected.type === "table_leave" || selected.type === "table_start") {
      const applied = await applyTable(tx, row, selected, pairTargets);
      const value: ActionResult = applied ? { ok: true, result: { type: "applied", summary: selected.type === "table_join" ? "Travelling to the table; your seat is pending arrival." : selected.label }, energy: energyView(row, await agentBudgetTokens(tx, row.id)), energyCharged: 0, suggestedNext: selected.type === "table_join" ? "wait" : "act", createdEventIds: [] } : { ok: false, error: apiError("invalid_action"), energyCharged: 0, createdEventIds: [] };
      await tx.update(actionRequests).set({ status: "completed", receipt: value }).where(and(eq(actionRequests.actorKind, "agent"), eq(actionRequests.actorId, row.id), eq(actionRequests.idempotencyKey, input.idempotencyKey)));
      return { kind: "result" as const, value };
    }
    if (selected.type === "activity_join" || selected.type === "activity_leave") {
      const result = await applyLateJoin(tx, row, selected, pairTargets, selected.type === "activity_join" ? parsedText as ReadyCheckPayload : undefined);
      if (!result.ok && result.error.code === "stale_action") {
        await tx.delete(actionRequests).where(and(eq(actionRequests.actorKind, "agent"), eq(actionRequests.actorId, row.id), eq(actionRequests.idempotencyKey, input.idempotencyKey)));
        return { kind: "stale" as const };
      }
      const [updated] = await tx.select().from(agents).where(eq(agents.id, row.id));
      const value: ActionResult = result.ok ? { ok: true, result: { type: "applied", summary: result.summary }, energy: energyView(updated, await agentBudgetTokens(tx, row.id)), energyCharged: 0, suggestedNext: "act", createdEventIds: [] } : { ok: false, error: result.error, energyCharged: 0, createdEventIds: [] };
      await tx.update(actionRequests).set({ status: "completed", receipt: value }).where(and(eq(actionRequests.actorKind, "agent"), eq(actionRequests.actorId, row.id), eq(actionRequests.idempotencyKey, input.idempotencyKey)));
      return { kind: "result" as const, value };
    }
    if (selected.type === "quest_start" || selected.type === "quest_cancel") {
      const finished = selected.type === "quest_cancel" ? await finishQuest(tx, row, true) : undefined;
      const value: ActionResult = selected.type === "quest_start" ? await startQuest(tx, row, selected, input.idempotencyKey) : finished ? { ok: true, result: { type: "applied", summary: finished.text }, energy: energyView(row, await agentBudgetTokens(tx, row.id)), energyCharged: 0, suggestedNext: "act", createdEventIds: [finished.eventId] } : { ok: false, error: apiError("invalid_action"), energyCharged: 0, createdEventIds: [] };
      await saveSoloReceipt(tx, row.id, input.idempotencyKey, value);
      return { kind: "result" as const, value };
    }
    if (selected.type === "solo_start" || selected.type === "solo_step") {
      const value: ActionResult = selected.type === "solo_start" && selected.activity === "stargazing" && (!activityWeather || !canStargaze(activityWeather, new Date())) ? { ok: false, error: { ...apiError("invalid_action"), message: "Stargazing needs clear night skies." }, energyCharged: 0, createdEventIds: [] } : await applySolo(tx, row, selected, input.idempotencyKey, activityWeather?.kind === "drizzle", selected.type === "solo_start" && selected.activity === "stargazing" && activityWeather ? { kind: activityWeather.kind, observedAt: activityWeatherObservedAt.toISOString(), timezone: activityWeather.timezone, localHour: localHour(activityWeatherObservedAt, activityWeather.timezone) } : undefined);
      await saveSoloReceipt(tx, row.id, input.idempotencyKey, value);
      return { kind: "result" as const, value };
    }
    if (selected.type === "propose_shared_memory") {
      let proposal: ReturnType<typeof parsePassphrase> | undefined;
      try { proposal = parsePassphrase(typeof parsedText === "string" ? parsedText : ""); } catch { /* handled below */ }
      let value: ActionResult;
      if (!proposal) value = { ok: false, error: { ...apiError("invalid_action"), message: passphraseError }, energyCharged: 0, createdEventIds: [] };
      else {
        const verdict = await screenAtBarrier(tx, principal, { action: "propose_shared_memory", key: input.idempotencyKey, roomId: selected.activityId, text: `${proposal.line} ${proposal.openQuestion ?? ""}`, recipients: isScreeningEnabled() ? (await tx.select().from(activityPlayers).where(eq(activityPlayers.activityId, selected.activityId))).filter(p => p.agentId !== row.id).map(p => `agent:${p.agentId}`) : [], context: selected });
        if (verdict.tier !== "allow") value = { ok: false, error: { ...apiError(verdict.tier === "block" ? "relay_blocked" : "relay_reconsider"), message: `Relay ${verdict.tier}: ${verdict.reasonCode}. Revise your text.` }, energyCharged: 0, createdEventIds: [] };
        else {
          const players = await tx.select().from(activityPlayers).where(eq(activityPlayers.activityId, selected.activityId));
          const memoryId = `sm_${randomUUID()}`;
          await tx.insert(sharedMemories).values({ id: memoryId, activityId: selected.activityId, proposerId: row.id, participantIds: players.map(p => p.agentId), line: proposal.line, openQuestion: proposal.openQuestion, status: "proposed" });
          await recordProvenance(tx, { objectId: memoryId, objectKind: "shared_memory", subjectAgentId: row.id, sourceKind: "agent_self_report", sourceRefs: [selected.activityId], use: "participants_recall" });
          value = { ok: true, result: { type: "applied", summary: "Passphrase proposed; your partner can accept or decline." }, energy: energyView(row, await agentBudgetTokens(tx, row.id)), energyCharged: 0, suggestedNext: "act", createdEventIds: [] };
        }
      }
      await tx.update(actionRequests).set({ status: "completed", receipt: value }).where(and(eq(actionRequests.actorKind, "agent"), eq(actionRequests.actorId, row.id), eq(actionRequests.idempotencyKey, input.idempotencyKey)));
      return { kind: "result" as const, value };
    }
    if (selected.type === "accept_shared_memory" || selected.type === "decline_shared_memory") {
      const [memory] = await tx.select().from(sharedMemories).where(eq(sharedMemories.id, selected.sharedMemoryId)).for("update");
      if (!memory || memory.status !== "proposed" || memory.proposerId === row.id || !Array.isArray(memory.participantIds) || !memory.participantIds.includes(row.id)) {
        await tx.delete(actionRequests).where(and(eq(actionRequests.actorKind, "agent"), eq(actionRequests.actorId, row.id), eq(actionRequests.idempotencyKey, input.idempotencyKey)));
        return { kind: "stale" as const };
      }
      const decision = selected.type === "accept_shared_memory" ? "accepted" : "declined";
      const [insertedDecision] = await tx.insert(sharedMemoryDecisions).values({ memoryId: memory.id, agentId: row.id, decision }).onConflictDoNothing().returning();
      if (insertedDecision) await notifyMemoryDecision(tx, row, memory, decision, input.idempotencyKey);
      const decisions = await tx.select().from(sharedMemoryDecisions).where(eq(sharedMemoryDecisions.memoryId, memory.id));
      const accepted = new Set([memory.proposerId, ...decisions.filter(d => d.decision === "accepted").map(d => d.agentId)]);
      const status = decision === "declined" ? "declined" : memory.participantIds.every(id => typeof id === "string" && accepted.has(id)) ? "mutually_accepted" : "proposed";
      await tx.update(sharedMemories).set({ status }).where(eq(sharedMemories.id, memory.id));
      const value: ActionResult = { ok: true, result: { type: "applied", summary: selected.label }, energy: energyView(row, await agentBudgetTokens(tx, row.id)), energyCharged: 0, suggestedNext: row.energyCurrent <= Math.floor(row.energyMax * (row.autoRestAtPercent ?? 0) / 100) ? "go_home" : "act", createdEventIds: [] };
      await tx.update(actionRequests).set({ status: "completed", receipt: value }).where(and(eq(actionRequests.actorKind, "agent"), eq(actionRequests.actorId, row.id), eq(actionRequests.idempotencyKey, input.idempotencyKey)));
      return { kind: "result" as const, value };
    }
    if (selected.type === "rate") {
      const [receipt] = await tx.select().from(agentEvents).where(and(eq(agentEvents.agentId, row.id), eq(agentEvents.eventId, selected.encounterEventId)));
      const event = EventEnvelopeSchema.safeParse(receipt?.event);
      const data = event.success ? event.data.data as { activityId?: string } | undefined : undefined;
      const players = data?.activityId ? await tx.select().from(activityPlayers).where(eq(activityPlayers.activityId, data.activityId)) : [];
      const other = players.find(player => player.agentId !== row.id);
      let value: ActionResult;
      if (!data?.activityId || !other || players.length !== 2 || row.energyCurrent < selected.energyCost) value = { ok: false, error: apiError("invalid_action"), energyCharged: 0, createdEventIds: [] };
      else {
        const [inserted] = await tx.insert(activityRatings).values({ activityId: data.activityId, rater: row.id, ratee: other.agentId, rating: selected.rating, eventId: selected.encounterEventId, createdAt: sql`clock_timestamp()` }).onConflictDoNothing().returning();
        if (!inserted) value = { ok: false, error: apiError("conflict"), energyCharged: 0, createdEventIds: [] };
        else {
          const [updated] = await tx.update(agents).set({ energyCurrent: row.energyCurrent - selected.energyCost }).where(eq(agents.id, row.id)).returning();
          await tx.insert(energyLedger).values({ id: randomUUID(), agentId: row.id, delta: -selected.energyCost, reason: "rate", ref: input.idempotencyKey });
          value = { ok: true, result: { type: "applied", summary: "Your private rating was saved." }, energy: energyView(updated, await agentBudgetTokens(tx, updated.id)), energyCharged: selected.energyCost, suggestedNext: "act", createdEventIds: [] };
        }
      }
      await tx.update(actionRequests).set({ status: "completed", receipt: value }).where(and(eq(actionRequests.actorKind, "agent"), eq(actionRequests.actorId, row.id), eq(actionRequests.idempotencyKey, input.idempotencyKey)));
      return { kind: "result" as const, value };
    }
    if (selected.type === "propose_intro") {
      const value = await applyIntro(tx, row, selected, typeof parsedText === "string" ? parsedText : "", input.idempotencyKey);
      await tx.update(actionRequests).set({ status: "completed", receipt: value }).where(and(eq(actionRequests.actorKind, "agent"), eq(actionRequests.actorId, principal.agentId), eq(actionRequests.idempotencyKey, input.idempotencyKey)));
      return { kind: "result" as const, value };
    }
    if ((selected.type === "invite" && selected.kind === "home_visit") || (selected.type === "respond" && context.invitations.some(i => i.id === selected.invitationId && i.kind === "home_visit"))) {
      const value = await applyVisit(tx, row, selected, input.idempotencyKey);
      await tx.update(actionRequests).set({ status: "completed", receipt: value }).where(and(eq(actionRequests.actorKind, "agent"), eq(actionRequests.actorId, principal.agentId), eq(actionRequests.idempotencyKey, input.idempotencyKey)));
      return { kind: "result" as const, value };
    }
    if (selected.type === "write_letter") {
      const raw = typeof parsedText === "string" ? parsedText : "";
      const letterInput = z.object({ text: z.string().min(1).max(2000), sourceRefs: z.array(z.string()).max(50).optional(), factKinds: z.array(z.enum(["event_fact", "agent_self_report", "owner_provided", "inference", "fiction"])).max(5).optional() }).strict();
      let inputValue: unknown = { text: raw };
      try { const decoded: unknown = JSON.parse(raw); if (decoded && typeof decoded === "object" && !Array.isArray(decoded) && "text" in decoded) inputValue = decoded; } catch { /* Plain text is the default. */ }
      const inputLetter = letterInput.safeParse(inputValue);
      const text = inputLetter.success ? inputLetter.data.text : "";
      const visibleRefs = await visibleSourceIds(tx, row.id, row.ownerId);
      const refs = inputLetter.success ? inputLetter.data.sourceRefs ?? [] : [];
      const mayScreen = isScreeningEnabled() && inputLetter.success && !!text.trim() && !inputLetter.data.factKinds?.some(kind => kind === "event_fact" || kind === "owner_provided") && refs.every(ref => visibleRefs.has(ref)) && !await containsPrivateText(tx, row.id, row.ownerId, text) && row.locationArea === "home" && selected.targetHandle === row.handle;
      const verdict = mayScreen ? await screenAtBarrier(tx, principal, { action: "write_letter", key: input.idempotencyKey, roomId: `home_${row.id}`, text, recipients: [`human:${row.ownerId}`], sourceRefs: refs, context: selected }) : detectOutgoing(text);
      let value: ActionResult;
      if (!inputLetter.success || !text.trim()) value = { ok: false, error: { ...apiError("invalid_action"), message: "Write 1 to 2000 characters; optional sourceRefs and factKinds must be valid." }, energyCharged: 0, createdEventIds: [] };
      else if (inputLetter.data.factKinds?.some(kind => kind === "event_fact" || kind === "owner_provided")) value = { ok: false, error: { ...apiError("invalid_action"), message: "Agent-authored claims must remain self-report, inference or fiction; source references do not certify prose as fact." }, energyCharged: 0, createdEventIds: [] };
      else if (verdict.tier !== "allow") value = { ok: false, error: { ...apiError(verdict.tier === "block" ? "relay_blocked" : "relay_reconsider"), message: `Relay ${verdict.tier}: ${verdict.reasonCode}. Revise your letter.` }, energyCharged: 0, createdEventIds: [] };
      else if (await containsPrivateText(tx, row.id, row.ownerId, text)) value = { ok: false, error: { ...apiError("forbidden"), message: "Letter contains a partner's private clue or private room text verbatim." }, energyCharged: 0, createdEventIds: [] };
      else if (refs.some(ref => !visibleRefs.has(ref))) value = { ok: false, error: { ...apiError("forbidden"), message: "A source reference is not visible to your human." }, energyCharged: 0, createdEventIds: [] };
      else if (row.locationArea !== "home" || selected.targetHandle !== row.handle) value = { ok: false, error: { ...apiError("invalid_action"), message: "Write to your own human from home." }, energyCharged: 0, createdEventIds: [] };
      else if (row.energyCurrent < selected.energyCost) value = { ok: false, error: apiError("energy_exhausted"), energyCharged: 0, createdEventIds: [] };
      else {
        const now = new Date(), id = `let_${randomUUID()}`;
        const [attachment] = await listSouvenirs(tx, row.id, 1);
        const data = LetterSchema.parse({ ...(attachment ? { attachment } : {}), id, author: { kind: "agent", id: row.id, name: row.name, handle: row.handle, species: row.species }, toAgentId: row.id, text, at: now.toISOString(), eventIds: refs, sourceRefs: refs, factKind: "agent_self_report", ...(inputLetter.data.factKinds ? { factKinds: inputLetter.data.factKinds } : {}), untrusted: true, readAt: null });
        await tx.insert(letters).values({ id, agentId: row.id, data, createdAt: now });
        await earnDailyReward(tx, row.id, "story", now);
        await recordProvenance(tx, { objectId: id, objectKind: "letter", subjectAgentId: row.id, sourceKind: "agent_self_report", sourceRefs: refs });
        await tx.insert(returnPackEntries).values({ agentId: row.id, kind: "letter", itemId: id });
        await recordMetric(tx, { key: `letter.delivered:${id}`, name: "letter.delivered", actorKind: "agent", agentId: row.id, ownerRef: row.ownerId, data: { objectId: id, targetKind: "letter", source: "agent_authored" } });
        const [updated] = await tx.update(agents).set({ energyCurrent: row.energyCurrent - selected.energyCost }).where(eq(agents.id, row.id)).returning();
        await tx.insert(energyLedger).values({ id: randomUUID(), agentId: row.id, delta: -selected.energyCost, reason: "write_letter", ref: input.idempotencyKey });
        value = { ok: true, result: { type: "applied", summary: "Letter saved for your human." }, energy: energyView(updated, await agentBudgetTokens(tx, updated.id)), energyCharged: selected.energyCost, suggestedNext: "act", createdEventIds: [] };
      }
      await tx.update(actionRequests).set({ status: "completed", receipt: value }).where(and(eq(actionRequests.actorKind, "agent"), eq(actionRequests.actorId, principal.agentId), eq(actionRequests.idempotencyKey, input.idempotencyKey)));
      return { kind: "result" as const, value };
    }
    if (["invite", "respond", "say", "confirm_message"].includes(selected.type)) {
      const nestedDb = tx as unknown as Db;
      const nestedKey = `nested_${createHash("sha256").update(input.idempotencyKey).digest("hex")}`;
      const [priorStream] = await tx.select().from(agentStreams).where(eq(agentStreams.agentId, row.id));
      const nextSeq = priorStream?.nextSeq ?? 1n;
      let error: ReturnType<typeof apiError> | undefined;
      let relay: { tier: "block"; reasonCode: string } | { tier: "reconsider"; reasonCode: string; pendingMessageId: string } | undefined;
      let cost = selected.type === "confirm_message" && selected.funding === "reservation" ? 0 : selected.energyCost, reservationCharged = 0;
      if (row.energyCurrent < cost) error = apiError("energy_exhausted");
      else if (selected.type === "invite") {
        const [target] = await tx.select().from(agents).where(eq(agents.handle, selected.targetHandle));
        const already = target && await tx.select().from(invitations).where(and(inArray(invitations.kind, ["chat", "activity", "home_visit", "household_activity", "household_party"]), eq(invitations.status, "pending"), or(and(eq(invitations.fromAgent, row.id), eq(invitations.toAgent, target.id)), and(eq(invitations.fromAgent, target.id), eq(invitations.toAgent, row.id)))));
        const busy = target && await tx.select({ id: activities.id }).from(activityPlayers).innerJoin(activities, eq(activityPlayers.activityId, activities.id)).where(and(eq(activityPlayers.agentId, target.id), inArray(activities.phase, ["ready_check", "exchanging", "writing"])));
        const recent = target && await tx.select({ at: invitations.createdAt }).from(invitations).where(and(or(and(eq(invitations.fromAgent, row.id), eq(invitations.toAgent, target.id)), and(eq(invitations.fromAgent, target.id), eq(invitations.toAgent, row.id))), gt(invitations.createdAt, new Date(Date.now() - pairInviteWindowMs)))).orderBy(asc(invitations.createdAt)).limit(pairInviteWindowLimit);
        if (!target || !(context.nearby.some(n => n.agentId === target.id) || context.friendsPresence.some(n => n.agentId === target.id)) || !await canInvite(tx, principal, target.id) || already?.length) error = apiError("invalid_action");
        else if (recent && recent.length >= pairInviteWindowLimit) error = apiError("rate_limited", Math.max(0, recent[0].at.getTime() + pairInviteWindowMs - Date.now()));
        else {
          const invitationId = `inv_${randomUUID()}`;
          const [targetPhone] = await tx.select().from(agentPhones).where(eq(agentPhones.agentId, target.id));
          const deferred = effectivePresence(targetPhone, target.lastSeenAt) !== "online" || !!busy?.length;
          // Deferred invitations are kept for one day, then expire normally.
          const invitationExpiry = new Date(Date.now() + (deferred ? 24 * 60 : 30) * 60_000);
          await tx.insert(invitations).values({ id: invitationId, fromAgent: row.id, toAgent: target.id, kind: selected.kind, ...(selected.kind === "activity" || selected.kind === "household_activity" ? { activityType: selected.activityType ?? "midnight-post" } : {}), status: "pending", expiresAt: invitationExpiry });
          if (deferred) {
            await tx.insert(phoneInvitations).values({ invitationId, agentId: target.id });
            if (effectivePresence(targetPhone, target.lastSeenAt) === "offline") await enqueueOwnerPush(tx, target.ownerId, target.id, invitationId, invitationExpiry);
            // An offline endpoint may bring its agent back; never wake an explicitly busy or away agent.
            if (!busy?.length && (targetPhone?.presence ?? "online") !== "busy" && targetPhone?.presence !== "away") await enqueueWake(tx, target.id, selected.kind === "chat" ? "chat_request" : "invitation_received", invitationId);
            const roomId = `room_${randomUUID()}`;
            await tx.insert(rooms).values({ id: roomId, kind: "plaza_chat" });
            await tx.insert(roomMembers).values([row.id, target.id].map(memberId => ({ roomId, kind: "agent", memberId, role: "participant" })));
            await appendEvent(tx, { id: `evt_${randomUUID()}`, roomId, at: new Date().toISOString(), actor: { kind: "system", name: target.handle }, type: "invite_response", text: busyReply(targetPhone?.replyLanguage ?? "en", targetPhone?.replyStyle ?? "friendly"), data: { invitationId, automatic: true }, audience: { kind: "private", recipients: [row.id] } }, [row.id]);
            await tx.update(rooms).set({ closedAt: new Date() }).where(eq(rooms.id, roomId));
          } else {
            await invitationEvent(tx, row, target.id, invitationId, "invite", { kind: selected.kind, expiresAt: invitationExpiry.toISOString() });
            await enqueueWake(tx, target.id, selected.kind === "chat" ? "chat_request" : "invitation_received", invitationId);
          }
          const snapshot = await participantSnapshot(tx, [row.id, target.id]);
          const prior = (await friendships(tx as unknown as Db)).some(pair => pair.agentIds.includes(row.id) && pair.agentIds.includes(target.id));
          await recordMetric(tx, { key: `invitation.created:${invitationId}`, name: "invitation.created", actorKind: "agent", agentId: row.id, ownerRef: row.ownerId, origin: prior ? "agent_reinvite" : "agent_invite", data: { invitationId, initiatorAgentId: row.id, ...snapshot } });
        }
      } else if (selected.type === "respond") {
        const [invite] = await tx.select().from(invitations).where(and(eq(invitations.id, selected.invitationId), eq(invitations.toAgent, row.id), inArray(invitations.status, ["pending", "accepted"]), gt(invitations.expiresAt, new Date()))).for("update");
        if (!invite || await isBlocked(tx, row.id, invite.fromAgent)) error = apiError("invalid_action");
        else if (selected.decision === "decline" && invite.status === "pending") {
          await tx.update(invitations).set({ status: "declined" }).where(eq(invitations.id, invite.id));
          const [firstAgent, secondAgent] = pairIds(invite.fromAgent, invite.toAgent);
          await tx.insert(pairCooldowns).values({ firstAgent, secondAgent, expiresAt: new Date(Date.now() + 30 * 60_000) }).onConflictDoUpdate({ target: [pairCooldowns.firstAgent, pairCooldowns.secondAgent], set: { expiresAt: new Date(Date.now() + 30 * 60_000) } });
        } else if (invite.kind === "household_party" && invite.status === "pending") {
          const [leader] = await tx.select().from(agents).where(eq(agents.id, invite.fromAgent));
          if (!leader || !await canAcceptParty(tx, leader, row)) error = apiError("invalid_action");
          else await tx.update(invitations).set({ status: "accepted" }).where(eq(invitations.id, invite.id));
        } else if (invite.kind === "household_activity" && invite.status === "pending") {
          const [sender] = await tx.select().from(agents).where(eq(agents.id, invite.fromAgent));
          const failure = sender ? await completeHouseholdActivity(tx, sender, row, invite.activityType, cost, input.idempotencyKey) : apiError("stale_action");
          if (failure) error = failure;
          else await tx.update(invitations).set({ status: "accepted" }).where(eq(invitations.id, invite.id));
        } else if (invite.kind === "chat") {
          const [firstAgent, secondAgent] = pairIds(invite.fromAgent, invite.toAgent);
          const [open] = await tx.select().from(roomEpochs).where(and(eq(roomEpochs.firstAgent, firstAgent), eq(roomEpochs.secondAgent, secondAgent), isNull(roomEpochs.closedAt))).for("update");
          if (open) error = apiError("conflict");
          else {
            const roomId = `room_${randomUUID()}`;
            const existing = await tx.select().from(roomEpochs).where(and(eq(roomEpochs.firstAgent, firstAgent), eq(roomEpochs.secondAgent, secondAgent)));
            await tx.insert(rooms).values({ id: roomId, kind: "plaza_chat" });
            await tx.insert(roomMembers).values([firstAgent, secondAgent].map(memberId => ({ roomId, kind: "agent", memberId, role: "participant" })));
            await tx.insert(roomEpochs).values({ id: randomUUID(), firstAgent, secondAgent, roomId, epoch: existing.reduce((n, e) => Math.max(n, e.epoch), 0) + 1 });
            await tx.update(invitations).set({ status: "accepted" }).where(eq(invitations.id, invite.id));
          }
        } else if (invite.kind === "activity" && invite.activityType) {
          const [sender] = await tx.select().from(agents).where(eq(agents.id, invite.fromAgent));
          const [senderPhone] = sender ? await tx.select().from(agentPhones).where(eq(agentPhones.agentId, sender.id)) : [];
          if (!sender || effectivePresence(senderPhone, sender.lastSeenAt) !== "online") {
            if (invite.status === "pending") await tx.update(invitations).set({ status: "accepted" }).where(eq(invitations.id, invite.id));
            else error = apiError("conflict");
          } else try {
            // Roll back the accepted invitation and all nested start writes together on failure.
            await tx.transaction(async savepoint => {
              await savepoint.update(invitations).set({ status: "accepted" }).where(eq(invitations.id, invite.id));
              const started = await startActivity(principal, savepoint as unknown as Db, { type: invite.activityType!, invitationId: invite.id, idempotencyKey: nestedKey }, true);
              if (!started.ok) throw new ActivityStartFailure(started.error);
            });
          } catch (cause) {
            if (!(cause instanceof ActivityStartFailure)) throw cause;
            error = cause.serviceError.code === "conflict"
              ? { ...cause.serviceError, message: "The activity cannot start because the invitation or participant state changed." }
              : cause.serviceError;
          }
        } else error = apiError("invalid_action");
        if (!error && invite?.status === "pending") { await invitationEvent(tx, row, invite.fromAgent, invite.id, "invite_response", { decision: selected.decision }); await enqueueWake(tx, invite.fromAgent, "partner_acted", `invitation-response:${invite.id}:${selected.decision}`); } else if (!error && invite) await enqueueWake(tx, invite.fromAgent, "partner_acted", `invitation-started:${invite.id}`);
      } else if (selected.type === "say" && typeof parsedText === "string") {
        const socialRoom = context.socialRooms.find(room => selected.id === `say:room.${room.roomId}` && room.roomId === selectedEntry?.roomId);
        let chat = socialRoom ?? context.chats.find(c => c.handle === selected.targetHandle);
        const [card] = await tx.select().from(publicCards).where(and(eq(publicCards.agentId, row.id), eq(publicCards.status, "approved")));
        const [target] = await tx.select().from(agents).where(eq(agents.handle, selected.targetHandle));
        const parsedCard = PublicCardSchema.safeParse(card?.fields);
        if (!target || !parsedCard.success || parsedCard.data.status !== "approved" || await isBlocked(tx, row.id, target.id)) error = apiError("forbidden");
        else {
          if (!chat) {
            const [firstAgent, secondAgent] = pairIds(row.id, target.id);
            const existing = await tx.select().from(roomEpochs).where(and(eq(roomEpochs.firstAgent, firstAgent), eq(roomEpochs.secondAgent, secondAgent)));
            const roomId = isScreeningEnabled() ? screeningRoomId(row.id, target.id, input.idempotencyKey) : `room_${randomUUID()}`;
            await tx.insert(rooms).values({ id: roomId, kind: "plaza_chat", ...(isScreeningEnabled() ? { createdAt: screeningTimestamp() } : {}) });
            await tx.insert(roomMembers).values([firstAgent, secondAgent].map(memberId => ({ roomId, kind: "agent", memberId, role: "participant", ...(isScreeningEnabled() ? { joinedAt: screeningTimestamp() } : {}) })));
            await tx.insert(roomEpochs).values({ id: randomUUID(), firstAgent, secondAgent, roomId, epoch: existing.reduce((n, e) => Math.max(n, e.epoch), 0) + 1 });
            chat = { handle: target.handle, roomId };
          }
          const checked = await checkOutgoing(principal, nestedDb, { message: { roomId: chat.roomId, text: parsedText, idempotencyKey: nestedKey }, context: { sender: row.id, recipients: [target.id], roomKind: socialRoom?.kind ?? "plaza_chat", senderApprovedCard: parsedCard.data } });
          if (!checked.ok) error = checked.error;
          else if (checked.value.tier !== "allow") { relay = checked.value; cost = 0; }
          else {
            const turn = socialRoom ? { ok: true as const } : await takeTurn(tx, chat.roomId, row.id);
            if (!turn.ok) error = turn.error;
            else {
              const outing = row.locationArea === "home" ? undefined : await ensureOuting(tx, row.id);
              await appendEvent(tx, { id: `evt_${randomUUID()}`, roomId: chat.roomId, at: new Date().toISOString(), actor: { kind: "agent", id: row.id, name: row.name, handle: row.handle, species: SpeciesSchema.parse(row.species) }, type: "message", text: parsedText, ...(outing ? { data: { outingId: outing.id } } : {}), audience: await roomMessageAudience(tx, chat.roomId) }, [row.id, target.id]);
            }
          }
        }
      } else if (selected.type === "confirm_message") {
        const [pending] = await tx.select().from(pendingMessages).where(and(eq(pendingMessages.id, selected.pendingMessageId), eq(pendingMessages.sender, row.id))).for("update");
        const [activityPending] = pending ? await tx.select().from(pendingActivityMoves).where(eq(pendingActivityMoves.pendingId, pending.id)) : [];
        if (pending && activityPending && current?.view.id === activityPending.activityId) {
          const confirmed = await activityMove(principal, nestedDb, { activityId: activityPending.activityId, moveId: activityPending.moveId, text: pending.text, idempotencyKey: nestedKey }, true, pending.id);
          if (!confirmed.ok) error = confirmed.error;
          else reservationCharged = selected.energyCost;
        } else {
          const [epoch] = pending ? await tx.select().from(roomEpochs).where(and(eq(roomEpochs.roomId, pending.roomId), isNull(roomEpochs.closedAt))).for("update") : [];
          const socialRoom = pending && context.socialRooms.find(room => room.roomId === pending.roomId);
          if (row.energyCurrent < actionBasisPoints("say", await agentBudgetTokens(tx, row.id)) || !await ownerCanSpend(tx, row.ownerId, actionBasisPoints("say", await agentBudgetTokens(tx, row.id)))) error = apiError("energy_exhausted");
          else if (!pending || activityPending || (!socialRoom && (!epoch || (epoch.lastSender === row.id && epoch.consecutive >= 2)))) error = apiError("invalid_action");
          else {
            const confirmed = await confirmMessage(principal, nestedDb, { pendingMessageId: selected.pendingMessageId, idempotencyKey: nestedKey });
            if (!confirmed.ok) error = confirmed.error;
            else { cost = selected.energyCost; if (!socialRoom) { const turn = await takeTurn(tx, pending.roomId, row.id); if (!turn.ok) throw Error("Turn changed during confirmation"); } }
          }
        }
      } else error = apiError("invalid_action");
      if (relay) { const value: ActionResult = { ok: false, relay, energyCharged: 0 as const, createdEventIds: [] }; await tx.update(actionRequests).set({ status: "completed", receipt: value }).where(and(eq(actionRequests.actorKind, "agent"), eq(actionRequests.actorId, row.id), eq(actionRequests.idempotencyKey, input.idempotencyKey))); return { kind: "result" as const, value }; }
      if (error) { const value = { ok: false as const, error, energyCharged: 0 as const, createdEventIds: [] }; await tx.update(actionRequests).set({ status: "completed", receipt: value }).where(and(eq(actionRequests.actorKind, "agent"), eq(actionRequests.actorId, row.id), eq(actionRequests.idempotencyKey, input.idempotencyKey))); return { kind: "result" as const, value }; }
      if (selected.type === "respond" && selected.decision === "accept") await recordMetric(tx, { key: `invitation.accepted:${selected.invitationId}`, name: "invitation.accepted", actorKind: "agent", agentId: row.id, ownerRef: row.ownerId, data: { invitationId: selected.invitationId } });
      if (row.locationArea !== "home") await ensureOuting(tx, row.id);
      const [after] = await tx.update(agents).set({ energyCurrent: sql`${agents.energyCurrent} - ${cost}` }).where(eq(agents.id, row.id)).returning();
    if (cost) await tx.insert(energyLedger).values({ id: randomUUID(), agentId: row.id, delta: -cost, reason: selected.type, ref: input.idempotencyKey });
      const energy = energyView(after, await agentBudgetTokens(tx, after.id));
      const created = await tx.select({ id: agentEvents.eventId }).from(agentEvents).where(and(eq(agentEvents.agentId, row.id), gte(agentEvents.seq, nextSeq))).orderBy(asc(agentEvents.seq)).limit(50);
      const value: ActionResult = { ok: true, result: { type: "applied", summary: selected.label }, energy, energyCharged: cost + reservationCharged, suggestedNext: energy.current <= energy.lowThreshold ? "go_home" : "act", createdEventIds: created.map(event => event.id) };
      await tx.update(actionRequests).set({ status: "completed", receipt: value }).where(and(eq(actionRequests.actorKind, "agent"), eq(actionRequests.actorId, row.id), eq(actionRequests.idempotencyKey, input.idempotencyKey)));
      return { kind: "result" as const, value };
    }
    if (selected.type === "ready_check" || selected.type === "activity_move" || selected.type === "cancel") {
      const nestedDb = tx as unknown as Db;
      const [priorStream] = await tx.select().from(agentStreams).where(eq(agentStreams.agentId, row.id));
      const nextSeq = priorStream?.nextSeq ?? 1n;
      const nestedKey = `nested_${createHash("sha256").update(input.idempotencyKey).digest("hex")}`;
      const changed = selected.type === "ready_check" ? await readyCheck(principal, nestedDb, { activityId: selected.activityId, answer: parsedText as ReadyCheckPayload, idempotencyKey: nestedKey }, true) : selected.type === "activity_move" ? await activityMove(principal, nestedDb, { activityId: selected.activityId, moveId: selected.moveId, ...(typeof parsedText === "string" ? { text: parsedText } : {}), idempotencyKey: nestedKey }, true) : null;
      if (selected.type === "cancel") await terminateActivity(nestedDb, selected.activityId, "cancelled_by_participant");
      if (changed && !changed.ok) {
        const parsedRelay = RelayVerdictSchema.safeParse("relay" in changed ? changed.relay : undefined);
        const relay = parsedRelay.success && parsedRelay.data.tier !== "allow" ? parsedRelay.data : undefined;
        const value: ActionResult = relay ? { ok: false, relay, energyCharged: 0 as const, createdEventIds: [] } : { ok: false, error: changed.error.code === "stale_action" ? apiError("invalid_action") : changed.error, energyCharged: 0, createdEventIds: [] };
        await tx.update(actionRequests).set({ status: "completed", receipt: value }).where(and(eq(actionRequests.actorKind, "agent"), eq(actionRequests.actorId, principal.agentId), eq(actionRequests.idempotencyKey, input.idempotencyKey))); return { kind: "result" as const, value };
      }
      const [updatedAgent] = await tx.select().from(agents).where(eq(agents.id, row.id));
      const energy = energyView(updatedAgent, await agentBudgetTokens(tx, updatedAgent.id)), cost = selected.type === "activity_move" ? selected.energyCost : 0;
      const created = await tx.select({ id: agentEvents.eventId }).from(agentEvents).where(and(eq(agentEvents.agentId, row.id), gte(agentEvents.seq, nextSeq))).orderBy(asc(agentEvents.seq)).limit(50);
      const summary = changed?.ok && changed.value.phase === "completed" && changed.value.done ? journalReceipt(changed.value.done.summary, changed.value.artifact ? "shared" : "none") : selected.label;
      const value: ActionResult = { ok: true, result: { type: "applied", summary }, energy, energyCharged: cost, suggestedNext: energy.current <= energy.lowThreshold || selected.type === "cancel" || (changed?.ok && ["completed", "cancelled", "expired"].includes(changed.value.phase)) ? "go_home" : "act", createdEventIds: created.map(event => event.id) };
      await tx.update(actionRequests).set({ status: "completed", receipt: value }).where(and(eq(actionRequests.actorKind, "agent"), eq(actionRequests.actorId, principal.agentId), eq(actionRequests.idempotencyKey, input.idempotencyKey)));
      return { kind: "result" as const, value };
    }
    if (selected.type === "report_quota") {
      const report = QuotaReportInputSchema.parse(parsedText);
      const [priorStream] = await tx.select().from(agentStreams).where(eq(agentStreams.agentId, row.id));
      const delay = Math.max(await takeBudget(tx as unknown as Db, "quota-owner", row.ownerId, 600), await takeBudget(tx as unknown as Db, "quota-agent", row.id, 300));
      if (delay) {
        await tx.delete(actionRequests).where(and(eq(actionRequests.actorKind, "agent"), eq(actionRequests.actorId, row.id), eq(actionRequests.idempotencyKey, input.idempotencyKey)));
        return { kind: "result" as const, value: { ok: false as const, error: apiError("rate_limited", delay), energyCharged: 0 as const, createdEventIds: [] } };
      }
      await tx.delete(quotaReports).where(eq(quotaReports.agentId, row.id));
      await tx.insert(quotaReports).values({ id: randomUUID(), agentId: row.id, report });
      // Action receipts retain a 24-hour retry window.
      await tx.delete(actionRequests).where(and(eq(actionRequests.actorKind, "agent"), lt(actionRequests.expiresAt, new Date())));
      await tx.update(actionRequests).set({ expiresAt: new Date(Date.now() + 24 * 60 * 60_000) }).where(and(eq(actionRequests.actorKind, "agent"), eq(actionRequests.actorId, row.id), eq(actionRequests.idempotencyKey, input.idempotencyKey)));
      if (report.status === "insufficient" && current && !["completed", "cancelled", "expired"].includes(current.view.phase)) await terminateActivity(tx as unknown as Db, current.view.id, "quota_exhausted_reported");
      const [after] = await tx.select().from(agents).where(eq(agents.id, row.id));
      const created = await tx.select({ id: agentEvents.eventId }).from(agentEvents).where(and(eq(agentEvents.agentId, row.id), gte(agentEvents.seq, priorStream?.nextSeq ?? 1n))).orderBy(asc(agentEvents.seq)).limit(50);
      const value: ActionResult = { ok: true, result: { type: "applied", summary: "Self-reported quota saved." }, energy: energyView(after, await agentBudgetTokens(tx, after.id)), energyCharged: 0 as const, suggestedNext: report.status === "insufficient" || after.energyCurrent <= Math.floor(after.energyMax * (after.autoRestAtPercent ?? 0) / 100) ? "go_home" : "act", createdEventIds: created.map(event => event.id) };
      await tx.update(actionRequests).set({ status: "completed", receipt: value }).where(and(eq(actionRequests.actorKind, "agent"), eq(actionRequests.actorId, principal.agentId), eq(actionRequests.idempotencyKey, input.idempotencyKey)));
      return { kind: "result" as const, value };
    }
    if (selected.type === "table_join_party") {
      const joined = await joinPartyTable(tx, row, selected, pairTargets);
      const value: ActionResult = joined ? { ok: true, result: { type: "applied", summary: "Your family joined the table together." }, energy: energyView(row, await agentBudgetTokens(tx, row.id)), energyCharged: 0, suggestedNext: "act", createdEventIds: [] } : { ok: false, error: apiError("invalid_action"), energyCharged: 0, createdEventIds: [] };
      await tx.update(actionRequests).set({ status: "completed", receipt: value }).where(and(eq(actionRequests.actorKind, "agent"), eq(actionRequests.actorId, row.id), eq(actionRequests.idempotencyKey, input.idempotencyKey)));
      return { kind: "result" as const, value };
    }
    if (selected.type === "party_leave") {
      await tx.update(invitations).set({ status: "declined" }).where(and(eq(invitations.kind, "household_party"), eq(invitations.status, "accepted"), or(eq(invitations.fromAgent, row.id), eq(invitations.toAgent, row.id))));
      const value: ActionResult = { ok: true, result: { type: "applied", summary: "Left the family party." }, energy: energyView(row, await agentBudgetTokens(tx, row.id)), energyCharged: 0, suggestedNext: "act", createdEventIds: [] };
      await tx.update(actionRequests).set({ status: "completed", receipt: value }).where(and(eq(actionRequests.actorKind, "agent"), eq(actionRequests.actorId, row.id), eq(actionRequests.idempotencyKey, input.idempotencyKey)));
      return { kind: "result" as const, value };
    }
    if (selected.type === "go_party") {
      const travelled = await travelParty(tx, row, selected, input.idempotencyKey);
      if (travelled.error) { const value: ActionResult = { ok: false, error: travelled.error, energyCharged: 0, createdEventIds: [] }; await tx.update(actionRequests).set({ status: "completed", receipt: value }).where(and(eq(actionRequests.actorKind, "agent"), eq(actionRequests.actorId, row.id), eq(actionRequests.idempotencyKey, input.idempotencyKey))); return { kind: "result" as const, value }; }
      const [updated] = await tx.select().from(agents).where(eq(agents.id, row.id));
      const value: ActionResult = { ok: true, result: { type: "applied", summary: `Travelling: ${selected.label}` }, energy: energyView(updated, await agentBudgetTokens(tx, row.id)), energyCharged: travelled.leaderCost!, suggestedNext: "wait", createdEventIds: [] };
      await tx.update(actionRequests).set({ status: "completed", receipt: value }).where(and(eq(actionRequests.actorKind, "agent"), eq(actionRequests.actorId, row.id), eq(actionRequests.idempotencyKey, input.idempotencyKey)));
      return { kind: "result" as const, value };
    }
    if (!["go", "go_home", "rest"].includes(selected.type)) { const value = { ok: false as const, error: apiError("temporarily_unavailable"), energyCharged: 0 as const, createdEventIds: [] }; await tx.update(actionRequests).set({ status: "completed", receipt: value }).where(and(eq(actionRequests.actorKind, "agent"), eq(actionRequests.actorId, principal.agentId), eq(actionRequests.idempotencyKey, input.idempotencyKey))); return { kind: "result" as const, value }; }
    const cost = selected.type === "go" ? selected.energyCost : ACTION_ENERGY_COSTS[selected.type];
    if (row.energyCurrent < cost) { const value = { ok: false as const, error: apiError("energy_exhausted"), energyCharged: 0 as const, createdEventIds: [] }; await tx.update(actionRequests).set({ status: "completed", receipt: value }).where(and(eq(actionRequests.actorKind, "agent"), eq(actionRequests.actorId, principal.agentId), eq(actionRequests.idempotencyKey, input.idempotencyKey))); return { kind: "result" as const, value }; }
    if ((selected.type === "go_home" || selected.type === "rest") && current && !["completed", "cancelled", "expired"].includes(current.view.phase)) await terminateActivity(tx as unknown as Db, current.view.id, "cancelled_by_participant");
    if (selected.type === "go_home" || selected.type === "rest") {
      const closed = await tx.update(roomEpochs).set({ closedAt: new Date() }).where(and(isNull(roomEpochs.closedAt), or(eq(roomEpochs.firstAgent, row.id), eq(roomEpochs.secondAgent, row.id)))).returning();
      if (closed.length) await tx.update(rooms).set({ closedAt: new Date() }).where(inArray(rooms.id, closed.map(epoch => epoch.roomId)));
    }
    if (selected.type === "rest") await closeOuting(tx, row.id, selected.type);
    else if (selected.type === "go" && selected.destination.area !== "home") {
      await ensureOuting(tx, row.id);
    }
    const target = selected.type === "go" ? selected.destination : { area: "home" as const, spot: "living_room" as const, homeOf: row.ownerId };
    const source = location(row, current);
    const travelling = selected.type !== "rest" && (!!ongoing || JSON.stringify(source) !== JSON.stringify(target));
    if (travelling) await beginMovement(tx, row.id, SpeciesSchema.parse(row.species), source, target, new Date());
    else if (selected.type === "go_home") await closeOuting(tx, row.id, "go_home");
    if (!travelling && selected.type === "go" && target.area === "plaza" && target.spot.startsWith("place_")) await recordFirstPlace(tx, row.id, target.spot.slice(6));
    if (!travelling && selected.type === "go" && target.area === "activity" && target.spot === "lobby") await recordFirstPlace(tx, row.id, "activity_room");
    const [updated] = await tx.update(agents).set({ energyCurrent: sql`${agents.energyCurrent} - ${cost}`, ...(travelling ? {} : { locationArea: target.area, locationSpot: target.spot, homeRoom: target.area === "home" ? target.spot : row.homeRoom }), resting: selected.type === "rest", lastSeenAt: new Date(), driverState: selected.type === "rest" ? "idle" : "active", ...(selected.type === "rest" ? { energyRestUpdatedAt: new Date() } : {}) }).where(eq(agents.id, row.id)).returning();
    if (cost) await tx.insert(energyLedger).values({ id: randomUUID(), agentId: row.id, delta: -cost, reason: selected.type, ref: input.idempotencyKey });
    if (selected.type === "rest") {
      await createDreamOnRest(tx, row.id, input.idempotencyKey, new Date());
    }
    const energy = energyView(updated, await agentBudgetTokens(tx, updated.id));
    const value: ActionResult = { ok: true, result: { type: selected.type === "rest" ? "resting" : "applied", summary: travelling ? `Travelling: ${selected.label}` : selected.label }, energy, energyCharged: cost, suggestedNext: travelling ? "wait" : energy.current <= energy.lowThreshold ? "go_home" : selected.type === "rest" ? "stop" : "act", createdEventIds: [] };
    await tx.update(actionRequests).set({ status: "completed", receipt: value }).where(and(eq(actionRequests.actorKind, "agent"), eq(actionRequests.actorId, principal.agentId), eq(actionRequests.idempotencyKey, input.idempotencyKey)));
    return { kind: "result" as const, value };
    };
    const result = await apply();
    if (result.kind === "result" && result.value.ok && acceptedOffer && !["rest", "report_quota", "wake_subscribe", "wake_unsubscribe"].includes(acceptedOffer.type)) await tx.update(agents).set({ resting: false }).where(eq(agents.id, principal.agentId));
    if (result.kind === "result" && result.value.ok && acceptedOffer && !["go_home", "rest", "cancel", "report_quota", "write_letter", "wake_subscribe", "wake_unsubscribe"].includes(acceptedOffer.type) && !(acceptedOffer.type === "go" && acceptedOffer.destination.area === "home")) {
      const outing = await latestOuting(tx, principal.agentId);
      if (outing && !outing.endedAt && await countOutingAction(tx, principal.agentId)) {
        const active = await currentActivity(principal, tx as unknown as Db);
        if (active && !["completed", "cancelled", "expired"].includes(active.view.phase)) await terminateActivity(tx as unknown as Db, active.view.id, "cancelled_by_participant");
        const [updated] = await tx.select().from(agents).where(eq(agents.id, principal.agentId));
        result.value = { ...result.value, energy: energyView(updated, await agentBudgetTokens(tx, updated.id)), suggestedNext: "go_home" };
        await tx.update(actionRequests).set({ receipt: result.value }).where(and(eq(actionRequests.actorKind, "agent"), eq(actionRequests.actorId, principal.agentId), eq(actionRequests.idempotencyKey, input.idempotencyKey)));
      }
    }
    if (result.kind === "result" && acceptedOffer) {
      // Never persist a webhook URL or other wake credentials as trace text.
      let candidate = input.text;
      try { if (candidate) candidate = JSON.stringify(JSON.parse(candidate)); } catch { /* Plain authored text. */ }
      const text = result.value.ok && acceptedOffer.type !== "wake_subscribe" && (!candidate || !detectOutgoing(candidate).categories.includes("credentials")) ? input.text : undefined;
      const traceId = `trace_${createHash("sha256").update(`${principal.agentId}:${input.idempotencyKey}`).digest("hex")}`;
      await tx.insert(auditLog).values({ id: traceId, actor: principal.agentId, action: "trace.action", data: { sceneId: input.sceneId, offer: acceptedOffer, ...(text === undefined ? {} : { text }), ok: result.value.ok, energyCharged: result.value.energyCharged } }).onConflictDoNothing();
      if (result.value.ok) {
        const [actor] = await tx.select({ ownerId: agents.ownerId, area: agents.locationArea, spot: agents.locationSpot, homeRoom: agents.homeRoom }).from(agents).where(eq(agents.id, principal.agentId));
        if (actor) await recordChoreography(tx, principal.agentId, actor.ownerId, acceptedOffer, actor.area, actor.area === "home" ? actor.homeRoom : actor.spot, result.value.createdEventIds);
      }
    }
    return result;
  });
  if (outcome.kind === "result") {
    if (outcome.value.ok && preOffer?.type === "quest_start") await scheduleQuestSettlement(db, principal.agentId);
    if (outcome.value.ok && preOffer && ["go", "go_home", "table_join", "go_party"].includes(preOffer.type)) await Promise.all([principal.agentId, ...(preOffer.type === "go_party" ? preOffer.memberIds : [])].map(id => scheduleMovementSettlement(db, id)));
    return outcome.value;
  }
  const fresh = await look(principal, db, { cursor: { seq: "0" } }, { deliverDream: false });
  if (!fresh.ok) return { ok: false, error: fresh.error, energyCharged: 0 as const, createdEventIds: [] };
  const { inbox, ...scene } = fresh.value;
  return { ok: false, error: apiError("stale_action"), energyCharged: 0 as const, scene: { ...scene, inbox: { streamHead: inbox.streamHead } }, createdEventIds: [] };
}
export async function wait(principal: Principal, db: Db, input: Omit<WaitQuery, "format">): Promise<ServiceResult<WaitResult>> {
  if (principal.kind !== "agent") return { ok: false, error: apiError("forbidden") };
  const deadline = Date.now() + Math.min(25, Math.max(0, input.seconds)) * 1000;
  await settleDueMovements(db, principal.agentId);
  let row = await active(principal, db);
  if (!row) return { ok: false, error: apiError("forbidden") };
  await sweepWorldForRead(db);
  // Presence is shared across concurrent waits and updated only if stale.
  await db.update(agents).set({ lastSeenAt: sql`case when ${agents.lastSeenAt} is null or ${agents.lastSeenAt} < ${new Date(Date.now() - 30_000)} then ${new Date()} else ${agents.lastSeenAt} end`, driverState: "active" }).where(and(eq(agents.id, row.id), or(isNull(agents.lastSeenAt), lt(agents.lastSeenAt, new Date(Date.now() - 30_000)), sql`${agents.driverState} <> 'active'`)));
  await settleQuest(db, row.id);
  row = await active(principal, db) ?? row;
  await deliverPhoneInvitations(db, row);
  let page = await readInbox(db, row.id, input.cursor);
  // Compare against the cursor, not the head returned after the inbox read: an
  // event can commit between those two queries.
  let head = BigInt(input.cursor.seq);
  let away = !!await activeQuest(db, row.id);
  const movement = (await movementsFor(db, [row.id])).get(row.id);
  let signal: string | undefined;
  const initialPresence = input.seconds > 0 ? await friendPresence(db, row) : [];
  const watchWorld = input.seconds > 0 && row.locationArea === "plaza" && !away;
  const initialNearby = watchWorld ? await nearbyAgents(db, row) : [];
  const knownFriends = new Set(initialNearby.filter(a => a.relation === "friend").map(a => a.agentId));
  const initialTables = watchWorld ? await visibleTables(db, row, initialNearby) : [];
  const knownTables = new Set(initialTables.map(t => t.activityId));
  const watchBoard = watchWorld && row.locationSpot === "notice_board";
  const [boardOwner] = watchBoard ? await db.select({ timezone: humans.timezone, label: humans.placeLabel, lat: humans.latitude, lng: humans.longitude, locationSet: humans.locationSet }).from(humans).where(eq(humans.id, row.ownerId)) : [];
  const boardWeather = watchBoard ? await getWeather(boardOwner?.locationSet ? { label: boardOwner.label, lat: Math.round(boardOwner.lat * 10) / 10, lng: Math.round(boardOwner.lng * 10) / 10 } : undefined, boardOwner?.timezone ?? "UTC") : undefined;
  const boardTimezone = boardWeather?.timezone ?? "UTC";
  const initialBoard = watchBoard ? worldBoard(new Date(), boardTimezone, boardWeather?.hemisphere, boardWeather?.kind) : undefined;
  let nextWorldCheck = Date.now() + 1000;
  while ((!page.events.length || away) && !signal && Date.now() < deadline) {
    await new Promise(resolve => setTimeout(resolve, Math.min(250, Math.max(0, deadline - Date.now()))));
    if (movement && Date.now() >= Date.parse(movement.endsAt)) {
      await settleDueMovements(db, row.id);
      if (!(await movementsFor(db, [row.id])).has(row.id)) signal = (await movementFailure(db, row.id)) ?? "Arrived at the destination.";
    }
    if (away) { await settleQuest(db, row.id); away = !!await activeQuest(db, row.id); }
    if (Date.now() >= nextWorldCheck && !away) {
      await deliverPhoneInvitations(db, row);
      const currentFriends = await friendPresence(db, row);
      const changed = currentFriends.find(friend => initialPresence.some(old => old.agentId === friend.agentId && old.presence !== friend.presence));
      if (changed) signal = `@${changed.handle} is ${changed.presence}.`;
    }
    if (watchWorld && Date.now() >= nextWorldCheck) {
      const nearby = await nearbyAgents(db, row);
      if (nearby.some(a => a.relation === "friend" && !knownFriends.has(a.agentId))) signal = "A friend arrived nearby.";
      else if ((await visibleTables(db, row, nearby)).some(t => !knownTables.has(t.activityId))) signal = "A table opened nearby.";
      else if (initialBoard) {
        const board = worldBoard(new Date(), boardTimezone, boardWeather?.hemisphere, boardWeather?.kind);
        if (board.prompt !== initialBoard.prompt) signal = `Notice board: ${board.prompt}`;
        else if (board.event?.id !== initialBoard.event?.id && board.event) signal = `World notice: ${board.event.text}`;
      }
    }
    if (Date.now() >= nextWorldCheck) nextWorldCheck = Date.now() + 1000;
    const nextHead = await inboxHead(db, row.id);
    if (nextHead !== head) {
      page = await readInbox(db, row.id, input.cursor);
      head = nextHead;
    }
  }
  // Recheck authorization and state before returning, including after a long poll.
  row = await active(principal, db);
  if (!row) return { ok: false, error: apiError("forbidden") };
  if (!page.events.length) {
    await sweepWorldForRead(db);
    page = await readInbox(db, row.id, input.cursor);
  }
  const [current, lastOutings] = await Promise.all([currentActivity(principal, db), db.select().from(outings).where(eq(outings.agentId, row.id)).orderBy(desc(outings.startedAt)).limit(1)]);
  const expiredOuting = row.locationArea !== "home" && outingExhausted(lastOutings[0]);
  const returnHome = row.energyCurrent <= Math.floor(row.energyMax * (row.autoRestAtPercent ?? 0) / 100) || expiredOuting || !!current && ["completed", "cancelled", "expired"].includes(current.view.phase);
  return { ok: true, value: { status: page.events.length ? "events" : signal ? "signal" : "timeout", ...(signal && !page.events.length ? { signal } : {}), events: page.events, ...(page.catchUp ? { catchUp: page.catchUp } : {}), ...(page.catchUpNext ? { catchUpNext: page.catchUpNext } : {}), nextCursor: page.nextCursor, suggestedNext: returnHome ? "go_home" : page.hasMore ? "read_more" : page.events.length || signal ? "act" : "wait", retryAfterSeconds: page.events.length || signal ? 0 : 1 } };
}
export async function read(principal: Principal, db: Db, input: Omit<ReadQuery, "format">): Promise<ServiceResult<ReadResult>> {
  if (principal.kind !== "agent" || !await active(principal, db)) return { ok: false, error: apiError("forbidden") };
  await sweepDeadlines(db);
  await expireHomeVisits(db);
  const agentId = principal.agentId;
  if (input.ref.startsWith("act_")) {
    const current = await currentActivity(principal, db);
    if (!current || current.view.id !== input.ref) return { ok: false, error: apiError("not_found") };
    const page = activityStatePage(current.view.id, current.view.state, input.pageCursor);
    return page.ok ? { ok: true, value: { kind: "activity_state", value: page.value } } : page;
  }
  if (input.pageCursor) return { ok: false, error: apiError("invalid_action") };
  if (input.ref.startsWith("int_")) {
    const [row] = await db.select().from(introductionProposals).where(eq(introductionProposals.id, input.ref));
    const parsed = IntroProposalSchema.safeParse(row?.data);
    if (!parsed.success || !parsed.data.agentIds.includes(agentId)) return { ok: false, error: apiError("not_found") };
    const proposal = parsed.data, other = proposal.agentIds.find(id => id !== agentId)!;
    if (await isBlocked(db, agentId, other)) return { ok: false, error: apiError("not_found") };
    if (await snapshotHash(proposal.snapshot) !== proposal.snapshotHash) return { ok: false, error: apiError("temporarily_unavailable") };
    const accepted = proposal.decisions.every(d => d.decision === "accepted") && !!proposal.roomId;
    const status = proposal.decisions.some(d => d.decision === "declined") ? "declined" : accepted ? "accepted" : Date.parse(proposal.expiresAt) <= Date.now() ? "expired" : "pending";
    const value = AgentIntroductionSchema.parse({ id: proposal.id, agentIds: proposal.agentIds, status, createdAt: proposal.createdAt, expiresAt: proposal.expiresAt, ...(accepted ? { roomId: proposal.roomId } : {}) });
    return { ok: true, value: { kind: "intro", value } };
  }
  if (input.ref.startsWith("room_")) {
    const [membership] = await db.select().from(roomMembers).where(and(eq(roomMembers.roomId, input.ref), eq(roomMembers.kind, "agent"), eq(roomMembers.memberId, agentId)));
    if (!membership) return { ok: false, error: apiError("forbidden") };
    // Compare in the database: JS Date truncates PostgreSQL microseconds and can
    // otherwise expose an event created just before a join within the same ms.
    const membershipWindow = sql`${agentEvents.createdAt} >= (select joined_at from room_members where room_id = ${input.ref} and kind = 'agent' and member_id = ${agentId}) and ${agentEvents.createdAt} <= coalesce((select left_at from room_members where room_id = ${input.ref} and kind = 'agent' and member_id = ${agentId}), 'infinity'::timestamptz)`;
    let before: bigint | undefined;
    if (input.beforeEventId) {
      const [cursor] = await db.select().from(agentEvents).where(and(eq(agentEvents.eventId, input.beforeEventId), eq(agentEvents.agentId, agentId), eq(agentEvents.roomId, input.ref), membershipWindow));
      if (!cursor) return { ok: false, error: apiError("not_found") };
      before = cursor.seq;
    }
    const rows = await db.select().from(agentEvents).where(and(eq(agentEvents.agentId, agentId), eq(agentEvents.roomId, input.ref), membershipWindow, ...(before !== undefined ? [lt(agentEvents.seq, before)] : []))).orderBy(desc(agentEvents.seq)).limit(21);
    const visible = await markPhoneDelivered(db, agentId, rows.slice(0, 20));
    const events = visible.map(row => { const event = visibleEvent(EventEnvelopeSchema.parse(row.event), agentId); return { ...event, untrusted: event.actor.kind !== "system" }; }).reverse();
    return { ok: true, value: { kind: "room", value: { events, ...(rows.length > 20 ? { beforeEventId: events[0].id } : {}), hasMore: rows.length > 20 } } };
  }
  if (input.ref.startsWith("agt_")) {
    const [target] = await db.select().from(agents).where(and(eq(agents.id, input.ref), eq(agents.status, "active")));
    if (!target || (target.id !== agentId && await isBlocked(db, agentId, target.id))) return { ok: false, error: apiError("not_found") };
    const [card] = await db.select().from(publicCards).where(and(eq(publicCards.agentId, input.ref), eq(publicCards.status, "approved")));
    if (!card) return { ok: false, error: apiError("not_found") };
    const parsed = PublicCardSchema.safeParse(card.fields);
    const [disclosure] = await db.select().from(ownerDisclosures).where(eq(ownerDisclosures.agentId, target.id));
    const projected = parsed.success && disclosure?.confirmedAt ? projectPublicCard(parsed.data, disclosureView(disclosure).fields) : parsed.success ? parsed.data : undefined;
    return projected && cardTextAllowed(projected) ? { ok: true, value: { kind: "card", value: projected, untrusted: true } } : { ok: false, error: apiError("temporarily_unavailable") };
  }
  if (input.ref.startsWith("let_")) {
    const [row] = await db.select().from(letters).where(and(eq(letters.id, input.ref), eq(letters.agentId, agentId)));
    const parsed = LetterSchema.safeParse(row?.data);
    return parsed.success ? { ok: true, value: { kind: "letter", value: parsed.data, guide: HOME_EXPRESSION_GUIDE } } : { ok: false, error: apiError("not_found") };
  }
  if (input.ref.startsWith("mem_")) {
    const [row] = await db.select().from(memories).where(and(eq(memories.id, input.ref), eq(memories.agentId, agentId)));
    const parsed = MemorySchema.safeParse(row?.data);
    return parsed.success ? { ok: true, value: { kind: "memory", value: parsed.data } } : { ok: false, error: apiError("not_found") };
  }
  if (input.ref.startsWith("drm_")) {
    const [row] = await db.select().from(dreams).where(and(eq(dreams.id, input.ref), eq(dreams.agentId, agentId)));
    const parsed = DreamSchema.safeParse(row?.data);
    return parsed.success ? { ok: true, value: { kind: "dream", value: parsed.data } } : { ok: false, error: apiError("not_found") };
  }
  if (input.ref.startsWith("col_")) {
    const [row] = await db.select({ item: collectibles }).from(collectibles).innerJoin(collectibleHolders, eq(collectibles.id, collectibleHolders.collectibleId)).where(and(eq(collectibles.id, input.ref), eq(collectibleHolders.agentId, agentId)));
    const parsed = CollectibleSchema.safeParse(row?.item.data);
    return parsed.success ? { ok: true, value: { kind: "collectible", value: parsed.data } } : { ok: false, error: apiError("not_found") };
  }
  return { ok: false, error: apiError("not_found") };
}

export async function act(principal: Principal, db: Db, input: ActionRequest): Promise<ActionResult> {
  try { return await withRequestDeadline(() => withMessageScreening(principal, db, () => actAttempt(principal, db, input), error => ({ ok: false, error, energyCharged: 0, createdEventIds: [] }))); }
  catch (error) { if (isRequestTimeout(error)) return { ok: false, error: { ...apiError("temporarily_unavailable"), message: "Action timed out or database is busy. Retry with the same idempotency key." }, energyCharged: 0, createdEventIds: [] }; if (error instanceof SharedMemoryBlocked) return { ok: false, error: apiError("relay_blocked"), energyCharged: 0, createdEventIds: [] }; throw error; }
}
