import { listSouvenirs } from "./souvenirs";
import { currentMeetingShare, meetingSnapshotCurrent, verifiedMeetingShares } from "./meeting-share";
import { HOME_EXPRESSION_GUIDE } from "../skills/catalog";
import { movementsFor, settleDueMovements } from "./movement";
import { activityCardPage, recordActivityCard } from "./activity-cards";
import { cardPosition } from "./output-pages";
import { disclosureView } from "./owner-disclosure";
import { publicCardText } from "./cards";
import { withMessageScreening, screenAtBarrier, screenPublicAtBarrier, isScreeningEnabled } from "./message-screening";
import { items } from "../../content/items/catalog";
import { SoloPoolSchema } from "../../content/solo";
import { giftConsents, gifts, inventoryItems } from "../db/schema/inventory";
import { soloCollection } from "./solo";
import { enqueueWake, wakeAvailable } from "./wake";
import { recordMetric } from "./metrics";
import { latestOuting } from "./outings";
import { sweepDeadlines } from "./activities";
import { projectSharedMemories } from "./shared-memory-projection";
import { safeDisplayName } from "./display-name";
import { safeEventIdentity } from "./inbox";
import { detectOutgoing } from "../safety/detector";
import { createHash, randomUUID } from "node:crypto";
import { and, asc, desc, eq, gt, gte, inArray, isNull, ne, sql } from "drizzle-orm";
import { agents, agentBindings, letters, memories, dreams, homeActivityState, collectibles, collectibleHolders, soloDraws, quotaReports, invitations, approvals, roomMembers, roomMessages, rooms, publicCards, ownerDisclosures, actionRequests, humans, sharedMemories, activities, activityCards, activityResults, wakeSubscriptions } from "../db/schema";
import { ownerFeedback, returnPackEntries, returnPackProgress, introductionProposals } from "../db/schema/home-extra";
import { friendships } from "./friendship";
import { getHuman } from "./identity";
import { energyView, lockEnergyOwners, sleepingAtHome } from "./energy";
import { budgetTokens, plannedOutingHoursRemaining } from "../../lib/energy/token-estimates";
import { QuotaReportInputSchema } from "../../contracts/energy";
import { appendEvent } from "./inbox";
import { homecomingSuggestions } from "./homecoming";
import { disclosureFactPack, disclosedCollectibles, visibleSourceIds } from "./disclosure";
import { canVisit, expireHomeVisits } from "./visits";
import { isBlocked } from "./safety";
import { canIntroduce } from "./intros";
import { ReturnPackQuerySchema, type ReturnPackQuery, apiError, CollectibleSchema, EventEnvelopeSchema, RoomMessagesPageSchema, HumanHomeSchema, PublicCardSchema, LetterSchema, MemorySchema, ReturnPackSchema, IntroProposalSchema, snapshotHash, type Principal, type HumanHome, type ApprovalDecision, type OwnerApprovalItem, type EventEnvelope, type RoomMessagesPage, type ReturnPack, type ReturnPackItem, type ReturnPackAckRequest } from "../../contracts";
import { type Db, type ServiceResult, type WriteOptions } from "./types";

// Recheck potentially due work before suppressing a sweep: deadlines and outings can
// be created by another request immediately after the last sweep.
const homeSweeps = new WeakMap<Db, number>();
const pendingHomeSweeps = new WeakMap<Db, Promise<void>>();
const HOME_SWEEP_INTERVAL_MS = 3_000;
async function performHomeSweep(db: Db) {
  const last = homeSweeps.get(db) ?? 0;
  if (Date.now() - last < HOME_SWEEP_INTERVAL_MS) {
    const now = new Date();
    const check = await db.execute<{ due: boolean }>(sql`select (
      exists (select 1 from activities where deadline_at <= ${now} and phase in ('waiting_partner', 'ready_check', 'exchanging', 'writing'))
      or exists (select 1 from invitations where status = 'pending' and expires_at <= ${now})
      or exists (select 1 from outings where ended_at is null and deadline_at <= ${now})
      or exists (select 1 from outings o join activity_players p on p.agent_id = o.agent_id join activities a on a.id = p.activity_id where o.return_reason in ('deadline', 'action_limit') and a.phase in ('waiting_partner', 'ready_check', 'exchanging', 'writing'))) as due`);
    if (!check.rows[0]?.due) return;
  }
  await sweepDeadlines(db);
  homeSweeps.set(db, Date.now());
}

async function sweepForHome(db: Db) {
  const previous = pendingHomeSweeps.get(db);
  const current = (async () => {
    if (previous) await previous;
    await performHomeSweep(db);
  })();
  pendingHomeSweeps.set(db, current);
  try { await current; } finally { if (pendingHomeSweeps.get(db) === current) pendingHomeSweeps.delete(db); }
}

/** Human-only: private Home projection scoped to the authenticated owner. */
export async function getHumanHome(principal: Principal, db: Db): Promise<ServiceResult<HumanHome>> {
  if (principal.kind !== "human") return { ok: false, error: apiError("forbidden") };
  const human = await getHuman(principal, db);
  if (!human.ok) return human;
  await settleDueMovements(db);
  await sweepForHome(db);
  await expireHomeVisits(db);
  const [rows, pending, roomRows, feedbackRows] = await Promise.all([
    db.select().from(agents).where(eq(agents.ownerId, principal.humanId)).orderBy(asc(agents.createdAt), asc(agents.id)),
    db.select().from(approvals).where(and(eq(approvals.humanId, principal.humanId), eq(approvals.status, "pending"))),
    db.select({ room: rooms }).from(roomMembers).innerJoin(rooms, eq(roomMembers.roomId, rooms.id)).where(and(eq(roomMembers.kind, "human"), eq(roomMembers.memberId, principal.humanId), isNull(roomMembers.leftAt))),
    db.select().from(ownerFeedback).where(eq(ownerFeedback.ownerId, principal.humanId)),
  ]);
  const ids = rows.map(row => row.id);
  const movements = await movementsFor(db, ids);
  const bindings = ids.length ? await db.select({ binding: agentBindings, agent: agents }).from(agentBindings).innerJoin(agents, eq(agentBindings.agentId, agents.id)).where(inArray(agentBindings.agentId, ids)) : [];
  const [letterRows, memoryRows, dreamRows, collectibleRows, quotaRows, journal, soloCards, roomActivityRows] = ids.length ? await Promise.all([
    db.select().from(letters).where(inArray(letters.agentId, ids)),
    db.select().from(memories).where(inArray(memories.agentId, ids)),
    db.select().from(dreams).where(inArray(dreams.agentId, ids)).orderBy(desc(dreams.createdAt)),
    db.select({ item: collectibles }).from(collectibles).innerJoin(collectibleHolders, eq(collectibleHolders.collectibleId, collectibles.id)).where(inArray(collectibleHolders.agentId, ids)),
    db.select().from(quotaReports).where(inArray(quotaReports.agentId, ids)).orderBy(desc(quotaReports.createdAt), desc(quotaReports.id)),
    db.select().from(activityCards).where(inArray(activityCards.agentId, ids)).orderBy(desc(activityCards.createdAt)),
    soloCollection(db, ids),
    db.select().from(homeActivityState).where(inArray(homeActivityState.agentId, ids)),
  ]) : [[], [], [], [], [], [], [], []];
  const consents = await db.select().from(giftConsents).where(eq(giftConsents.ownerId, principal.humanId));
  const placedItems = ids.length ? await db.select().from(inventoryItems).where(and(inArray(inventoryItems.agentId, ids), inArray(inventoryItems.location, ["living_room", "kitchen", "bathroom"]))) : [];
  const inventoryDecorations = placedItems.filter(i => i.definitionId !== "legacy-collectible").flatMap(i => { const placement = i.location; return (placement === "living_room" || placement === "kitchen" || placement === "bathroom") && items[i.definitionId] ? [{ id: i.id, title: items[i.definitionId].name, placement }] : []; });
  const receivedGifts = ids.length ? await db.select().from(gifts).where(inArray(gifts.recipientId, ids)).orderBy(desc(gifts.createdAt)) : [];
  const giftCollectibleIds = receivedGifts.filter(g => g.definitionId.startsWith("legacy:collectible:")).map(g => g.definitionId.slice("legacy:collectible:".length));
  const giftDrawIds = receivedGifts.filter(g => g.definitionId.startsWith("legacy:card:")).map(g => g.definitionId.slice("legacy:card:".length));
  const [giftCollectibles, giftDraws] = await Promise.all([
    giftCollectibleIds.length ? db.select().from(collectibles).where(inArray(collectibles.id, giftCollectibleIds)) : [],
    giftDrawIds.length ? db.select().from(soloDraws).where(inArray(soloDraws.id, giftDrawIds)) : [],
  ]);
  const giftName = (id: string) => {
    if (id.startsWith("legacy:collectible:")) { const parsed = CollectibleSchema.safeParse(giftCollectibles.find(c => `legacy:collectible:${c.id}` === id)?.data); return parsed.success ? parsed.data.title : "Collectible"; }
    if (id.startsWith("legacy:card:")) { const draw = giftDraws.find(d => `legacy:card:${d.id}` === id); const pool = SoloPoolSchema.safeParse(draw?.pool); return pool.success ? pool.data.cards.find(c => c.id === draw?.cardId)?.name ?? "Activity card" : "Activity card"; }
    return items[id]?.name ?? "Gift";
  };
  const journalResults = journal.length ? await db.select({ activityId: activityResults.activityId, data: activityResults.data, svg: activityResults.svg }).from(activityResults).where(inArray(activityResults.activityId, journal.map(c => c.activityId))) : [];
  const journalArtifacts = new Map(journalResults.filter(r => r.svg && r.data && typeof r.data === "object" && ("cocreate" in r.data || "arcade" in r.data || "souvenir" in r.data || ("title" in r.data && r.data.title === "Teach each other one thing"))).map(r => [r.activityId, r.svg!]));
  // These projections need W1's encounter/approval/room integration; fail closed instead of hiding records.
  if (pending.some(a => !["approve_card", "home_visit", "introduction"].includes(a.kind))) return { ok: false, error: apiError("temporarily_unavailable") };
  const [shared, relationships] = await Promise.all([projectSharedMemories(db, await db.select().from(sharedMemories).where(eq(sharedMemories.status, "mutually_accepted"))), friendships(db)]);
  const friends = relationships.filter(e => e.agentIds.some(id => ids.includes(id))).map(e => ({ ...e, sharedMemories: shared.filter(m => m.status === "mutually_accepted" && e.agentIds.every(id => m.participantIds.includes(id))).sort((x, y) => y.createdAt.localeCompare(x.createdAt)).slice(0, 3) }));
  const eligibleRooms = roomRows.filter(({ room }) => !room.closedAt && ["home_visit", "group4"].includes(room.kind) && !(room.kind === "home_visit" && room.createdAt.getTime() + 30 * 60_000 <= Date.now()));
  const roomIds = eligibleRooms.map(({ room }) => room.id);
  const members = roomIds.length ? await db.select({ member: roomMembers, humanName: humans.publicName, agentName: agents.name, agentStatus: agents.status }).from(roomMembers)
    .leftJoin(humans, and(eq(roomMembers.kind, "human"), eq(humans.id, roomMembers.memberId)))
    .leftJoin(agents, and(ne(roomMembers.kind, "human"), eq(agents.id, roomMembers.memberId)))
    .where(and(inArray(roomMembers.roomId, roomIds), isNull(roomMembers.leftAt))) : [];
  const activeRooms = await Promise.all(eligibleRooms.filter(({ room }) => members.filter(({ member }) => member.roomId === room.id && member.kind !== "human").every(({ agentStatus }) => agentStatus === "active")).map(async ({ room }) => {
    let shares: import("zod").infer<typeof import("../../contracts").MeetingShareSchema>[] | undefined;
    let boundNames = false;
    if (room.kind === "group4") {
      const [stored] = await db.select().from(introductionProposals).where(sql`${introductionProposals.data}->>'roomId' = ${room.id}`);
      const proposal = IntroProposalSchema.safeParse(stored?.data);
      if (proposal.success && proposal.data.snapshot.shareHashes) boundNames = true;
      if (proposal.success && proposal.data.snapshot.shareHashes && proposal.data.decisions.every(d => d.decision === "accepted") && proposal.data.decisions.some(d => d.humanId === principal.humanId) && await snapshotHash(proposal.data.snapshot) === proposal.data.snapshotHash && await canIntroduce(db, proposal.data.agentIds, [proposal.data.decisions[0].humanId, proposal.data.decisions[1].humanId], proposal.data.snapshot.author.kind === "agent" ? proposal.data.snapshot.author.id : undefined)) {
        const saved = await verifiedMeetingShares(stored.shares, proposal.data.snapshot.shareHashes, proposal.data.agentIds);
        if (saved) shares = (await Promise.all(saved.map(share => currentMeetingShare(db, share)))).filter((share): share is NonNullable<typeof share> => !!share);
      }
    }
    return { roomId: room.id, kind: room.kind, title: room.kind === "home_visit" ? "Home visit" : "Introduction", members: members.filter(({ member }) => member.roomId === room.id).flatMap(({ member, humanName, agentName }) => {
      const shared = shares?.find(share => member.kind === "human" ? share.ownerId === member.memberId : share.agentId === member.memberId);
      const name = boundNames ? (shared ? member.kind === "human" ? shared.ownerName : shared.agentName : "Name withheld") : member.kind === "human" ? humanName : agentName;
      return name === null ? [] : [{ kind: member.kind, id: member.memberId, name: detectOutgoing(name).tier === "allow" ? name : "Name withheld", role: member.role }];
    }), ...(shares ? { shares } : {}), openedAt: room.createdAt.toISOString() };
  }));
  const cardAndDisclosure = ids.length ? await db.select({ card: publicCards, disclosure: ownerDisclosures }).from(agents).leftJoin(publicCards, eq(publicCards.agentId, agents.id)).leftJoin(ownerDisclosures, eq(ownerDisclosures.agentId, agents.id)).where(inArray(agents.id, ids)) : [];
  const disclosureRows = cardAndDisclosure.flatMap(item => item.disclosure ? [item.disclosure] : []);
  const cardRows = cardAndDisclosure.flatMap(item => item.card ? [item.card] : []);
  // Reset sibling energy under the same canonical owner/agent locks as getEnergy.
  const energyRows = ids.length ? await db.transaction(async tx => {
    const owned = await tx.select({ id: agents.id }).from(agents).where(and(inArray(agents.id, ids), eq(agents.ownerId, principal.humanId)));
    if (owned.length !== ids.length) return [];
    await lockEnergyOwners(tx, ids);
    return tx.select().from(agents).where(inArray(agents.id, ids));
  }) : [];
  const wakes = ids.length ? await db.select().from(wakeSubscriptions).where(inArray(wakeSubscriptions.agentId, ids)) : [];
  const projections = [];
  for (const row of rows) {
    const energyRow = energyRows.find(item => item.id === row.id && item.ownerId === principal.humanId);
    if (!energyRow) return { ok: false, error: apiError("forbidden") };
    const quota = quotaRows.find(q => q.agentId === row.id);
    const parsedQuota = QuotaReportInputSchema.safeParse(quota?.report);
    const e = energyView(energyRow, budgetTokens(parsedQuota.success ? parsedQuota.data.dailyBudgetTokens : undefined), plannedOutingHoursRemaining(await latestOuting(db, row.id)));
    const room = ["living_room", "kitchen", "bathroom"].includes(row.homeRoom ?? "") ? row.homeRoom : "living_room";
    const location = row.locationArea === "plaza" ? { area: "plaza", spot: row.locationSpot } : row.locationArea === "activity" ? { area: "activity", spot: "lobby" } : { area: "home", spot: room, homeOf: row.ownerId };
    const storedCard = cardRows.find(card => card.agentId === row.id);
    const parsedCard = storedCard ? PublicCardSchema.safeParse(storedCard.fields) : null;
    if (storedCard && (!parsedCard?.success || parsedCard.data.version !== storedCard.version || parsedCard.data.status !== storedCard.status)) return { ok: false, error: apiError("temporarily_unavailable") };
    const wake = wakes.find(w => w.agentId === row.id);
    projections.push({ disclosure: disclosureView(disclosureRows.find(item => item.agentId === row.id)), wake: { allowed: row.wakeAllowed, available: wakeAvailable(), subscribed: !!wake && !wake.disabledAt, failures: wake?.failures ?? 0, gaveUp: !!wake && wake.failures >= 5 }, card: parsedCard?.success ? parsedCard.data : null, agent: { id: row.id, ownerId: row.ownerId, name: safeDisplayName(row.name, row.handle), species: row.species, petLook: row.petLook, ...(row.appearancePromptPending ? { appearancePromptPending: true } : {}), runtime: row.runtime, runtimeDeclaredBy: "agent", handle: row.handle, status: row.status, energy: { ...e, limit: e.max, held: e.reserved, available: e.current, spent: e.max - e.current - e.reserved }, energySettings: { limit: row.energyMax, max: row.energyMax, autoRestAtPercent: row.autoRestAtPercent }, ...(quota ? { latestQuota: { source: "self_reported", reportedAt: quota.createdAt.toISOString(), report: quota.report, untrusted: true } } : {}), createdAt: row.createdAt.toISOString() }, presence: { location, ...(movements.has(row.id) ? { movement: movements.get(row.id) } : {}), homeRoom: room, lastSeenAt: (row.lastSeenAt ?? row.createdAt).toISOString(), driverState: row.driverState, sleeping: sleepingAtHome(energyRow) } });
  }
  const feedback = (kind: string, id: string) => feedbackRows.find(f => f.targetKind === kind && f.targetId === id)?.kind ?? null;
  const bindingValues = bindings.map(({ binding, agent }) => ({ id: binding.id, agentId: agent.id, ownerId: agent.ownerId, handle: agent.handle, pairingCode: binding.pairingCode, status: binding.status, createdAt: binding.createdAt.toISOString() }));
  const cardApprovals = [];
  for (const approval of pending.filter(a => a.kind === "approve_card")) {
    const row = cardRows.find(card => card.agentId === approval.ref);
    const card = PublicCardSchema.safeParse(approval.cardDraft ?? row?.fields);
    if (!row || !card.success || card.data.status !== "draft" || (row.status === "draft" && card.data.version !== row.version) || (row.status === "approved" && card.data.version <= row.version)) return { ok: false, error: apiError("temporarily_unavailable") };
    cardApprovals.push({ kind: "approve_card", id: approval.id, agentId: row.agentId, card: card.data });
  }
  const visitRefs = pending.filter(a => a.kind === "home_visit").map(a => a.ref);
  const invitationRows = visitRefs.length ? await db.select().from(invitations).where(and(inArray(invitations.id, visitRefs), eq(invitations.status, "accepted"))) : [];
  const visitApprovals = [];
  for (const approval of pending.filter(a => a.kind === "home_visit")) {
    const invitation = invitationRows.find(item => item.id === approval.ref);
    if (!invitation || invitation.expiresAt <= new Date()) continue;
    visitApprovals.push({ kind: "home_visit", id: approval.id, request: { id: approval.id, hostHumanId: principal.humanId, hostAgentId: invitation.fromAgent, guestAgentId: invitation.toAgent, status: "pending", createdAt: invitation.createdAt.toISOString(), expiresAt: invitation.expiresAt.toISOString() } });
  }
  const introRefs = pending.filter(a => a.kind === "introduction").map(a => a.ref);
  const introRows = introRefs.length ? await db.select().from(introductionProposals).where(inArray(introductionProposals.id, introRefs)) : [];
  const introApprovals = [];
  for (const approval of pending.filter(a => a.kind === "introduction")) {
    const row = introRows.find(item => item.id === approval.ref);
    const proposal = IntroProposalSchema.safeParse(row?.data);
    if (!proposal.success || proposal.data.snapshotHash !== approval.snapshotHash || await snapshotHash(proposal.data.snapshot) !== approval.snapshotHash) return { ok: false, error: apiError("temporarily_unavailable") };
    if (new Date(proposal.data.expiresAt) <= new Date() || proposal.data.decisions.some(d => d.decision === "declined") || !proposal.data.decisions.some(d => d.humanId === principal.humanId && d.decision === "pending")) continue;
    let ownShare;
    if (proposal.data.snapshot.shareHashes) {
      const saved = await verifiedMeetingShares(row?.shares, proposal.data.snapshot.shareHashes, proposal.data.agentIds);
      const index = proposal.data.decisions.findIndex(d => d.humanId === principal.humanId);
      if (!saved || index < 0) return { ok: false, error: apiError("temporarily_unavailable") };
      ownShare = saved[index];
    }
    introApprovals.push({ kind: "introduction", id: approval.id, proposal: proposal.data, ...(ownShare ? { ownShare } : {}) });
  }
  const bindingApprovals = bindingValues.filter(binding => binding.status === "pending_confirmation").map(binding => ({ kind: "approve_binding", id: `apr_${binding.id.slice(4)}`, binding }));
  const visibleIds = [...new Set([...ids, ...friends.flatMap(f => f.agentIds), ...visitApprovals.flatMap(a => [a.request.hostAgentId, a.request.guestAgentId])])];
  const visibleRows = visibleIds.length ? await db.select({ id: agents.id, name: agents.name, handle: agents.handle, species: agents.species, petLook: agents.petLook }).from(agents).where(and(inArray(agents.id, visibleIds), eq(agents.status, "active"))) : [];
  const people = visibleRows.map(row => ({ id: row.id, name: safeDisplayName(row.name, row.handle), handle: row.handle, species: row.species, petLook: row.petLook }));
  const friendsWithPeople = friends.filter(friend => friend.agentIds.every(id => people.some(person => person.id === id))).map(friend => ({ ...friend, participants: people.filter(person => friend.agentIds.includes(person.id)) }));
  const parsed = HumanHomeSchema.safeParse({ inventoryDecorations, giftConsents: consents.map(c => c.senderAgentId), gifts: receivedGifts.map(g => ({ id: g.id, recipientId: g.recipientId, senderId: g.senderId, itemName: giftName(g.definitionId), letter: g.letter, at: g.createdAt.toISOString() })), journal: journal.map(c => ({ id: c.id, title: c.title, markdown: c.markdown, createdAt: c.createdAt.toISOString(), unseen: c.seenAt === null, ...(journalArtifacts.has(c.activityId) ? { artifact: { title: c.title, svg: journalArtifacts.get(c.activityId)! } } : {}) })), roomActivities: roomActivityRows.map(row => ({ agentId: row.agentId, room: row.room, summary: row.summary, completedAt: row.completedAt.toISOString() })), soloCards, people, human: human.value, bindings: bindingValues, agents: projections, letters: letterRows.map(row => ({ ...row.data as object, feedback: feedback("letter", row.id) })), memories: memoryRows.map(row => row.data), dreams: dreamRows.map(row => ({ ...row.data as object, at: row.createdAt.toISOString() })), collectibles: [...new Map(collectibleRows.map(row => [row.item.id, { ...row.item.data as object, feedback: feedback("artifact", row.item.id) }])).values()], friends: friendsWithPeople, approvals: [...bindingApprovals, ...cardApprovals, ...visitApprovals, ...introApprovals], unreadLetters: letterRows.filter(row => !(row.data as { readAt?: string | null }).readAt).length, activeRooms });
  return parsed.success ? { ok: true, value: parsed.data } : { ok: false, error: apiError("temporarily_unavailable") };
}

/** Human-only: check ownership, expiry, card version or introduction snapshot before consent. */
async function decideApprovalAttempt(principal: Principal, db: Db, input: { approvalId: string; decision: ApprovalDecision } & WriteOptions): Promise<ServiceResult<OwnerApprovalItem>> {
  if (principal.kind !== "human") return { ok: false, error: apiError("forbidden") };
  const hash = createHash("sha256").update(JSON.stringify(["approval", input.approvalId, input.decision])).digest("hex");
  return db.transaction(async tx => {
    const [approval] = await tx.select().from(approvals).where(and(eq(approvals.id, input.approvalId), eq(approvals.humanId, principal.humanId))).for("update");
    if (!approval) return { ok: false, error: apiError("forbidden") };
    const [claim] = await tx.insert(actionRequests).values({ actorKind: "human", actorId: principal.humanId, idempotencyKey: input.idempotencyKey, requestHash: hash, status: "pending" }).onConflictDoNothing().returning();
    if (!claim) {
      const [prior] = await tx.select().from(actionRequests).where(and(eq(actionRequests.actorKind, "human"), eq(actionRequests.actorId, principal.humanId), eq(actionRequests.idempotencyKey, input.idempotencyKey)));
      return prior && prior.requestHash === hash && prior.status === "completed" ? prior.receipt as ServiceResult<OwnerApprovalItem> : { ok: false, error: apiError("conflict") };
    }
    let result: ServiceResult<OwnerApprovalItem> = { ok: false, error: apiError("temporarily_unavailable") };
    if (approval.status !== "pending") result = { ok: false, error: apiError("conflict") };
    else if (approval.kind === "approve_card") {
      const [row] = await tx.select({ card: publicCards }).from(publicCards).innerJoin(agents, eq(publicCards.agentId, agents.id)).where(and(eq(publicCards.agentId, approval.ref), eq(agents.ownerId, principal.humanId))).for("update");
      const card = PublicCardSchema.safeParse(approval.cardDraft ?? row?.card.fields);
      if (!row || !card.success || card.data.status !== "draft" || input.decision.expectedVersion !== card.data.version || (row.card.status === "draft" && card.data.version !== row.card.version) || (row.card.status === "approved" && card.data.version <= row.card.version)) result = { ok: false, error: apiError("conflict") };
      else {
        if (isScreeningEnabled() && input.decision.decision === "accept") {
          const verdict = await screenPublicAtBarrier(tx, principal, { action: "publish_public_card", key: input.idempotencyKey, text: publicCardText(card.data), context: { approval, card: row.card, expectedVersion: input.decision.expectedVersion } });
          if (verdict.tier !== "allow") return { ok: false, error: apiError(verdict.tier === "block" ? "relay_blocked" : "relay_reconsider") };
        }
        const value: OwnerApprovalItem = { kind: "approve_card", id: approval.id, agentId: row.card.agentId, card: card.data };
        if (input.decision.decision === "accept") {
          await tx.update(publicCards).set({ version: card.data.version, status: "approved", fields: { ...card.data, status: "approved", approvedAt: new Date().toISOString() } }).where(eq(publicCards.agentId, row.card.agentId));
          await tx.update(agents).set({ name: safeDisplayName(card.data.agentName, "Agent") }).where(eq(agents.id, row.card.agentId));
        }
        await tx.update(approvals).set({ status: input.decision.decision === "accept" ? "accepted" : "declined" }).where(eq(approvals.id, approval.id));
        result = { ok: true, value };
      }
    }
    else if (approval.kind === "home_visit") {
      const [invitation] = await tx.select().from(invitations).where(eq(invitations.id, approval.ref)).for("update");
      const [host] = invitation ? await tx.select().from(agents).where(and(eq(agents.id, invitation.fromAgent), eq(agents.ownerId, principal.humanId), eq(agents.status, "active"))) : [];
      const [guest] = invitation ? await tx.select().from(agents).where(and(eq(agents.id, invitation.toAgent), eq(agents.status, "active"))) : [];
      if (!invitation || !host || !guest || invitation.status !== "accepted" || invitation.kind !== "home_visit") result = { ok: false, error: apiError("conflict") };
      else if (invitation.expiresAt <= new Date()) {
        await tx.update(invitations).set({ status: "expired" }).where(eq(invitations.id, invitation.id));
        await tx.update(approvals).set({ status: "expired" }).where(eq(approvals.id, approval.id));
        result = { ok: false, error: apiError("conflict") };
      } else if (!await canVisit(tx, host.id, guest.id)) result = { ok: false, error: apiError("forbidden") };
      else {
        const request = { id: approval.id, hostHumanId: principal.humanId, hostAgentId: host.id, guestAgentId: guest.id, createdAt: invitation.createdAt.toISOString(), expiresAt: invitation.expiresAt.toISOString() };
        if (input.decision.decision === "decline") {
          await tx.update(approvals).set({ status: "declined" }).where(eq(approvals.id, approval.id));
          await tx.update(invitations).set({ status: "declined" }).where(eq(invitations.id, invitation.id));
          result = { ok: true, value: { kind: "home_visit", id: approval.id, request: { ...request, status: "declined" } } };
        } else {
          const epoch = await tx.execute(sql`select 1 from information_schema.columns where table_schema = current_schema() and table_name = 'room_members' and column_name = 'joined_at'`);
          if (!epoch.rows.length) result = { ok: false, error: apiError("temporarily_unavailable") };
          else {
            const id = `room_${randomUUID()}`, now = new Date();
            await tx.insert(rooms).values({ id, kind: "home_visit", createdAt: now });
            await tx.execute(sql`insert into room_members (room_id, kind, member_id, role, joined_at) values (${id}, 'human', ${principal.humanId}, 'host', ${now}), (${id}, 'agent', ${host.id}, 'host', ${now}), (${id}, 'agent', ${guest.id}, 'guest', ${now})`);
            await tx.update(approvals).set({ status: "accepted" }).where(eq(approvals.id, approval.id));
            result = { ok: true, value: { kind: "home_visit", id: approval.id, request: { ...request, status: "accepted", roomId: id } } };
          }
        }
      }
    }
    else if (approval.kind === "introduction") {
      const [stored] = await tx.select().from(introductionProposals).where(eq(introductionProposals.id, approval.ref)).for("update");
      const parsed = IntroProposalSchema.safeParse(stored?.data);
      if (!stored || !parsed.success || !approval.snapshotHash || input.decision.snapshotHash !== approval.snapshotHash || parsed.data.snapshotHash !== approval.snapshotHash || await snapshotHash(parsed.data.snapshot) !== approval.snapshotHash) result = { ok: false, error: apiError("conflict") };
      else {
        const proposal = parsed.data, index = proposal.decisions.findIndex(d => d.humanId === principal.humanId);
        const current = proposal.decisions[index];
        if (!current || current.decision !== "pending" || proposal.decisions.some(d => d.decision === "declined") || new Date(proposal.expiresAt) <= new Date()) result = { ok: false, error: apiError("conflict") };
        else if (input.decision.decision === "accept" && !await canIntroduce(tx, proposal.agentIds, [proposal.decisions[0].humanId, proposal.decisions[1].humanId], proposal.snapshot.author.kind === "agent" ? proposal.snapshot.author.id : undefined)) result = { ok: false, error: apiError("forbidden") };
        else if (input.decision.decision === "accept" && proposal.snapshot.shareHashes && !(await (async () => {
          const shares = await verifiedMeetingShares(stored.shares, proposal.snapshot.shareHashes!, proposal.agentIds);
          return !!shares && (await Promise.all(shares.map(share => currentMeetingShare(tx, share)))).every(Boolean);
        })())) result = { ok: false, error: apiError("stale_version") };
        else {
          const decisions = proposal.decisions.map((d, i) => i === index ? { ...d, decision: input.decision.decision === "accept" ? "accepted" as const : "declined" as const, decidedAt: new Date().toISOString() } : d) as typeof proposal.decisions;
          const bothAccepted = decisions.every(d => d.decision === "accepted");
          const epoch = bothAccepted ? await tx.execute(sql`select 1 from information_schema.columns where table_schema = current_schema() and table_name = 'room_members' and column_name = 'joined_at'`) : null;
          if (bothAccepted && !epoch?.rows.length) result = { ok: false, error: apiError("temporarily_unavailable") };
          else {
            let roomId: string | undefined;
            if (bothAccepted) {
              roomId = `room_${randomUUID()}`;
              const now = new Date();
              await tx.insert(rooms).values({ id: roomId, kind: "group4", createdAt: now });
              await tx.execute(sql`insert into room_members (room_id, kind, member_id, role, joined_at) values (${roomId}, 'human', ${decisions[0].humanId}, 'participant', ${now}), (${roomId}, 'human', ${decisions[1].humanId}, 'participant', ${now}), (${roomId}, 'agent', ${proposal.agentIds[0]}, 'participant', ${now}), (${roomId}, 'agent', ${proposal.agentIds[1]}, 'participant', ${now})`);
            }
            const updated = IntroProposalSchema.parse({ ...proposal, decisions, ...(roomId ? { roomId } : {}) });
            await tx.update(introductionProposals).set({ data: updated }).where(eq(introductionProposals.id, stored.id));
            await tx.update(approvals).set({ status: input.decision.decision === "accept" ? "accepted" : "declined" }).where(eq(approvals.id, approval.id));
            result = { ok: true, value: { kind: "introduction", id: approval.id, proposal: updated } };
          }
        }
      }
    }
    if (result.ok && input.decision.decision === "accept") {
      const owned = await tx.select({ id: agents.id }).from(agents).where(eq(agents.ownerId, principal.humanId));
      const affected = result.value.kind === "approve_card" ? [result.value.agentId] : result.value.kind === "home_visit" ? [result.value.request.hostAgentId] : result.value.kind === "introduction" ? result.value.proposal.agentIds : [];
      for (const agent of owned.filter(a => affected.includes(a.id))) await enqueueWake(tx, agent.id, "human_approved", approval.id);
    }
    if (result.ok && (result.value.kind === "home_visit" || result.value.kind === "introduction")) {
      const agentId = result.value.kind === "home_visit" ? result.value.request.hostAgentId : (await tx.select().from(agents).where(and(inArray(agents.id, result.value.proposal.agentIds), eq(agents.ownerId, principal.humanId))))[0]?.id;
      const trip = agentId ? await latestOuting(tx, agentId) : undefined;
      await recordMetric(tx, { key: `owner.intervention_recorded:${approval.id}`, name: "owner.intervention_recorded", actorKind: "human", ownerRef: principal.humanId, outingId: trip && !trip.endedAt ? trip.id : undefined, data: { kind: "approval", decision: input.decision.decision, source: "authenticated_consent", coverage: "unknown" } });
    }
    await tx.update(actionRequests).set({ status: "completed", receipt: result }).where(and(eq(actionRequests.actorKind, "human"), eq(actionRequests.actorId, principal.humanId), eq(actionRequests.idempotencyKey, input.idempotencyKey)));
    return result;
  });
}

/** Human-only: verify three/four-party room membership; author and mark text untrusted. */
async function sendHumanMessageAttempt(principal: Principal, db: Db, input: { roomId: string; text: string } & WriteOptions): Promise<ServiceResult<EventEnvelope>> {
  if (principal.kind !== "human") return { ok: false, error: apiError("forbidden") };
  if (!input.text.trim() || input.text.length > 1000) return { ok: false, error: apiError("invalid_action") };
  const hash = createHash("sha256").update(JSON.stringify(["human_message", input.roomId, input.text])).digest("hex");
  return db.transaction(async tx => {
    await expireHomeVisits(tx);
    const [initialMember] = await tx.select().from(roomMembers).where(and(eq(roomMembers.roomId, input.roomId), eq(roomMembers.kind, "human"), eq(roomMembers.memberId, principal.humanId), isNull(roomMembers.leftAt)));
    if (!initialMember) return { ok: false, error: apiError("forbidden") };
    // Match agent actions' lock order before locking the room to avoid a
    // human/agent send deadlock while appendEvent locks agent streams.
    const agentMembers = await tx.select().from(roomMembers).where(and(eq(roomMembers.roomId, input.roomId), eq(roomMembers.kind, "agent"), isNull(roomMembers.leftAt)));
    if (agentMembers.length) await tx.select({ id: agents.id }).from(agents).where(inArray(agents.id, agentMembers.map(member => member.memberId))).orderBy(asc(agents.id)).for("update");
    const [room] = await tx.select().from(rooms).where(eq(rooms.id, input.roomId)).for("update");
    const [member] = await tx.select().from(roomMembers).where(and(eq(roomMembers.roomId, input.roomId), eq(roomMembers.kind, "human"), eq(roomMembers.memberId, principal.humanId)));
    if (!room || !member || member.leftAt || !["home_visit", "group4"].includes(room.kind)) return { ok: false, error: apiError("forbidden") };
    const [claim] = await tx.insert(actionRequests).values({ actorKind: "human", actorId: principal.humanId, idempotencyKey: input.idempotencyKey, requestHash: hash, status: "pending" }).onConflictDoNothing().returning();
    if (!claim) {
      const [prior] = await tx.select().from(actionRequests).where(and(eq(actionRequests.actorKind, "human"), eq(actionRequests.actorId, principal.humanId), eq(actionRequests.idempotencyKey, input.idempotencyKey)));
      return prior && prior.requestHash === hash && prior.status === "completed" ? prior.receipt as ServiceResult<EventEnvelope> : { ok: false, error: apiError("conflict") };
    }
    let result: ServiceResult<EventEnvelope>;
    if (room.closedAt || (room.kind === "home_visit" && Date.now() >= room.createdAt.getTime() + 30 * 60_000)) result = { ok: false, error: apiError("conflict") };
    else if (room.kind === "group4" && !await meetingSnapshotCurrent(tx, room.id)) result = { ok: false, error: apiError("stale_version") };
    else {
      const [human] = await tx.select().from(humans).where(eq(humans.id, principal.humanId));
      if (!human) return { ok: false, error: apiError("forbidden") };
      const members = (await tx.select().from(roomMembers).where(and(eq(roomMembers.roomId, room.id), eq(roomMembers.kind, "agent")))).filter(m => !m.leftAt);
      for (let i = 0; i < members.length; i++) for (let j = i + 1; j < members.length; j++) if (await isBlocked(tx, members[i].memberId, members[j].memberId)) {
        const blocked: ServiceResult<EventEnvelope> = { ok: false, error: apiError("forbidden") };
        await tx.update(actionRequests).set({ status: "completed", receipt: blocked }).where(and(eq(actionRequests.actorKind, "human"), eq(actionRequests.actorId, principal.humanId), eq(actionRequests.idempotencyKey, input.idempotencyKey)));
        return blocked;
      }
      const verdict = await screenAtBarrier(tx, principal, { action: "human_message", key: input.idempotencyKey, roomId: room.id, text: input.text, recipients: members.map(m => `agent:${m.memberId}`), context: { room, member } });
      if (verdict.tier !== "allow") {
        result = { ok: false, error: apiError(verdict.tier === "reconsider" ? "relay_reconsider" : "relay_blocked") };
        await tx.update(actionRequests).set({ status: "completed", receipt: result }).where(and(eq(actionRequests.actorKind, "human"), eq(actionRequests.actorId, principal.humanId), eq(actionRequests.idempotencyKey, input.idempotencyKey)));
        return result;
      }
      const event: EventEnvelope = { id: `evt_${randomUUID()}`, roomId: room.id, at: new Date().toISOString(), actor: { kind: "human", id: human.id, name: detectOutgoing(human.publicName).tier === "allow" ? human.publicName : "Human" }, type: "message", text: input.text, audience: { kind: "room" } };
      await appendEvent(tx, event, members.map(m => m.memberId));
      result = { ok: true, value: event };
    }
    await tx.update(actionRequests).set({ status: "completed", receipt: result }).where(and(eq(actionRequests.actorKind, "human"), eq(actionRequests.actorId, principal.humanId), eq(actionRequests.idempotencyKey, input.idempotencyKey)));
    return result;
  });
}

/** Agent-only: return source-grounded stories for its human; never synthesize evidence. */
export async function returnPack(principal: Principal, db: Db, query: Partial<ReturnPackQuery> = {}): Promise<ServiceResult<ReturnPack>> {
  if (principal.kind !== "agent") return { ok: false, error: apiError("forbidden") };
  const parsedQuery = ReturnPackQuerySchema.safeParse(query);
  if (!parsedQuery.success) return { ok: false, error: apiError("invalid_action") };
  try { cardPosition(parsedQuery.data.cardsCursor); } catch { return { ok: false, error: apiError("invalid_action") }; }
  const pageQuery = parsedQuery.data;
  // One read-only snapshot prevents a concurrently committed queue entry from
  // advancing past facts that were absent in an earlier statement's snapshot.
  return db.transaction<ServiceResult<ReturnPack>>(async tx => {
  const [agent] = await tx.select().from(agents).where(and(eq(agents.id, principal.agentId), eq(agents.ownerId, principal.ownerId), eq(agents.status, "active")));
  if (!agent) return { ok: false, error: apiError("forbidden") };
  const facts = await disclosureFactPack(tx, agent.id, agent.ownerId), cards = await disclosedCollectibles(tx, agent.id);
  const [progress] = await tx.select().from(returnPackProgress).where(eq(returnPackProgress.agentId, agent.id));
  const after = pageQuery.afterSeq && BigInt(pageQuery.afterSeq) > (progress?.ackSeq ?? 0n) ? BigInt(pageQuery.afterSeq) : progress?.ackSeq ?? 0n;
  const entries = await tx.select().from(returnPackEntries).where(and(eq(returnPackEntries.agentId, agent.id), gt(returnPackEntries.seq, after))).orderBy(asc(returnPackEntries.seq)).limit(pageQuery.limit + 1);
  const letterRows = await tx.select().from(letters).where(eq(letters.agentId, agent.id));
  const visibleRefs = await visibleSourceIds(tx, agent.id, agent.ownerId);
  const items: ReturnPackItem[] = [];
  let upToSeq = after, consumed = 0;
  for (const entry of entries.slice(0, pageQuery.limit)) {
    consumed++; upToSeq = entry.seq;
    if (entry.kind === "memory") {
      const fact = facts.find(f => `mem_${f.id.slice(4)}` === entry.itemId);
      if (fact) {
        const item = MemorySchema.parse({ id: entry.itemId, agentId: agent.id, author: fact.actor, text: fact.text, at: fact.at, eventIds: [fact.id], factKind: fact.actor.kind === "human" ? "owner_provided" : (fact.data as { factKind?: string } | undefined)?.factKind === "fiction" ? "fiction" : "event_fact", sourceRefs: [fact.id], untrusted: true });
        items.push({ kind: "memory", seq: entry.seq.toString(), item, eventIds: item.eventIds });
      }
    } else if (entry.kind === "letter") {
      const parsed = LetterSchema.safeParse(letterRows.find(r => r.id === entry.itemId)?.data);
      if (parsed.success && (parsed.data.sourceRefs ?? parsed.data.eventIds ?? []).every(id => visibleRefs.has(id))) items.push({ kind: "letter", seq: entry.seq.toString(), item: parsed.data, eventIds: parsed.data.eventIds ?? parsed.data.sourceRefs ?? [] });
    } else if (entry.kind === "collectible") {
      const item = cards.find(c => c.id === entry.itemId);
      if (item) items.push({ kind: "collectible", seq: entry.seq.toString(), item, eventIds: item.eventIds });
    }
  }
  let unseen;
  try { unseen = await activityCardPage(tx, agent.id, { limit: pageQuery.limit, cursor: pageQuery.cardsCursor }, true); }
  catch (error) { if (error instanceof Error && error.message === "Invalid page cursor") return { ok: false, error: apiError("invalid_action") }; throw error; }
  const souvenirs = await listSouvenirs(tx, agent.id, pageQuery.limit);
  return { ok: true, value: ReturnPackSchema.parse({ guide: HOME_EXPRESSION_GUIDE, ...(souvenirs.length ? { souvenirs } : {}), unseenCards: unseen.items, ...(unseen.nextCursor ? { unseenCardsNextCursor: unseen.nextCursor } : {}), ...(consumed < entries.length ? { nextCursor: upToSeq.toString() } : {}), agentId: agent.id, generatedAt: new Date().toISOString(), upToSeq: upToSeq.toString(), hasMore: consumed < entries.length, items, suggestions: homecomingSuggestions(facts), tellYourHuman: "Share source-grounded stories; label suggestions; ask your human for approvals." }) };
  }, { isolationLevel: "repeatable read", accessMode: "read only" });
}

export async function acknowledgeReturnPack(principal: Principal, db: Db, input: ReturnPackAckRequest): Promise<ServiceResult<{ upToSeq: string }>> {
  if (principal.kind !== "agent") return { ok: false, error: apiError("forbidden") };
  const hash = createHash("sha256").update(JSON.stringify(["return_pack_ack", input.upToSeq])).digest("hex");
  return db.transaction(async tx => {
    const [agent] = await tx.select().from(agents).where(and(eq(agents.id, principal.agentId), eq(agents.ownerId, principal.ownerId), eq(agents.status, "active"))).for("update");
    if (!agent) return { ok: false, error: apiError("forbidden") };
    const [claim] = await tx.insert(actionRequests).values({ actorKind: "agent", actorId: agent.id, idempotencyKey: input.idempotencyKey, requestHash: hash, status: "pending" }).onConflictDoNothing().returning();
    if (!claim) {
      const [prior] = await tx.select().from(actionRequests).where(and(eq(actionRequests.actorKind, "agent"), eq(actionRequests.actorId, agent.id), eq(actionRequests.idempotencyKey, input.idempotencyKey)));
      return prior?.requestHash === hash && prior.status === "completed" ? prior.receipt as ServiceResult<{ upToSeq: string }> : { ok: false, error: apiError("conflict") };
    }
    const [head] = await tx.select().from(returnPackEntries).where(eq(returnPackEntries.agentId, agent.id)).orderBy(desc(returnPackEntries.seq)).limit(1);
    let result: ServiceResult<{ upToSeq: string }>;
    if (BigInt(input.upToSeq) > (head?.seq ?? 0n)) result = { ok: false, error: apiError("invalid_action") };
    else {
      const [progress] = await tx.insert(returnPackProgress).values({ agentId: agent.id, ackSeq: BigInt(input.upToSeq) }).onConflictDoUpdate({ target: returnPackProgress.agentId, set: { ackSeq: sql`greatest(${returnPackProgress.ackSeq}, ${input.upToSeq}::bigint)` } }).returning();
      result = { ok: true, value: { upToSeq: progress.ackSeq.toString() } };
    }
    await tx.update(actionRequests).set({ status: "completed", receipt: result }).where(and(eq(actionRequests.actorKind, "agent"), eq(actionRequests.actorId, agent.id), eq(actionRequests.idempotencyKey, input.idempotencyKey)));
    return result;
  });
}


/** Deny history until W1's membership epoch column is available. */
export async function readHumanMessages(principal: Principal, db: Db, input: { roomId: string; beforeEventId?: string }): Promise<ServiceResult<RoomMessagesPage>> {
  if (principal.kind !== "human") return { ok: false, error: apiError("forbidden") };
  const [member] = await db.select().from(roomMembers).where(and(eq(roomMembers.roomId, input.roomId), eq(roomMembers.kind, "human"), eq(roomMembers.memberId, principal.humanId)));
  if (!member) return { ok: false, error: apiError("forbidden") };
  const available = await db.execute(sql`select 1 from information_schema.columns where table_schema = current_schema() and table_name = 'room_members' and column_name = 'joined_at'`);
  if (!available.rows.length) return { ok: false, error: apiError("temporarily_unavailable") };
  const [epoch] = await db.select({ joinedAt: sql<string>`joined_at` }).from(roomMembers).where(and(eq(roomMembers.roomId, input.roomId), eq(roomMembers.kind, "human"), eq(roomMembers.memberId, principal.humanId)));
  const joinedAt = new Date(epoch.joinedAt);
  if (Number.isNaN(joinedAt.getTime())) return { ok: false, error: apiError("temporarily_unavailable") };
  const rows = await db.select().from(roomMessages).where(and(eq(roomMessages.roomId, input.roomId), gte(roomMessages.createdAt, joinedAt))).orderBy(asc(roomMessages.createdAt), asc(roomMessages.id));
  const visible = rows.filter(row => {
    if (member.leftAt && row.createdAt > member.leftAt) return false;
    const event = EventEnvelopeSchema.parse(row.event);
    // Agent room broadcasts may be addressed only to other agents; do not infer
    // consent to expose their text to humans from room membership alone.
    if (event.actor.kind === "agent" && event.audience.kind === "room" && event.type === "message") return false;
    return event.audience.kind === "room" || event.audience.recipients.includes(principal.humanId);
  });
  const before = input.beforeEventId ? visible.findIndex(row => row.id === input.beforeEventId) : visible.length;
  if (before < 0) return { ok: false, error: apiError("not_found") };
  const start = Math.max(0, before - 20), page = visible.slice(start, before);
  const events = page.map((row, index) => { const event = safeEventIdentity(EventEnvelopeSchema.parse(row.event)); return { ...event, seq: String(start + index + 1), untrusted: event.actor.kind !== "system" }; });
  return { ok: true, value: RoomMessagesPageSchema.parse({ roomId: input.roomId, events, nextCursor: start ? page[0]?.id ?? null : null, hasMore: start > 0 }) };
}

/** Host closes an existing home visit; replay cannot close another room. */
export async function closeHomeVisit(principal: Principal, db: Db, input: { roomId: string } & WriteOptions): Promise<ServiceResult<{ ok: true }>> {
  if (principal.kind !== "human") return { ok: false, error: apiError("forbidden") };
  const hash = createHash("sha256").update(JSON.stringify(["close_home_visit", input.roomId])).digest("hex");
  return db.transaction(async tx => {
    // Match message sends: lock participating agents before the room.
    const participants = await tx.select({ agent: agents }).from(roomMembers).innerJoin(agents, eq(agents.id, roomMembers.memberId)).where(and(eq(roomMembers.roomId, input.roomId), eq(roomMembers.kind, "agent"), isNull(roomMembers.leftAt))).orderBy(asc(agents.id));
    if (participants.length) await tx.select({ id: agents.id }).from(agents).where(inArray(agents.id, participants.map(p => p.agent.id))).orderBy(asc(agents.id)).for("update");
    const [room] = await tx.select().from(rooms).where(and(eq(rooms.id, input.roomId), inArray(rooms.kind, ["home_visit", "group4"]))).for("update");
    const [host] = await tx.select().from(roomMembers).where(and(eq(roomMembers.roomId, input.roomId), eq(roomMembers.kind, "human"), eq(roomMembers.memberId, principal.humanId)));
    if (!room || !host || host.leftAt || (room.kind === "home_visit" && host.role !== "host")) return { ok: false, error: apiError("forbidden") };
    const [claim] = await tx.insert(actionRequests).values({ actorKind: "human", actorId: principal.humanId, idempotencyKey: input.idempotencyKey, requestHash: hash, status: "pending" }).onConflictDoNothing().returning();
    if (!claim) {
      const [previous] = await tx.select().from(actionRequests).where(and(eq(actionRequests.actorKind, "human"), eq(actionRequests.actorId, principal.humanId), eq(actionRequests.idempotencyKey, input.idempotencyKey)));
      return previous && previous.requestHash === hash && previous.status === "completed" ? previous.receipt as ServiceResult<{ ok: true }> : { ok: false, error: apiError("conflict") };
    }
    if (!room.closedAt) {
      const now = new Date();
      await tx.update(rooms).set({ closedAt: now }).where(eq(rooms.id, room.id));
      if (room.kind === "group4" && participants.length === 2) {
        const id = `evt_${randomUUID()}`, actor = { kind: "system" as const, name: "World" }, text = "Your four-party meeting ended.";
        const event = EventEnvelopeSchema.parse({ id, roomId: room.id, at: now.toISOString(), actor, type: "system", text, audience: { kind: "room" } });
        await appendEvent(tx, event, participants.map(p => p.agent.id));
        const activityId = `act_${randomUUID()}`;
        await recordActivityCard(tx, { id: activityId, type: "four-party-meeting", roomId: room.id, title: "Four-party meeting", when: now.toISOString(), where: "Meeting room", outcome: "success", resultSummary: text, participants: participants.map(({ agent }) => ({ agentId: agent.id, handle: agent.handle, energySpent: 0, collectible: false, memories: 1 })) });
        await tx.update(activities).set({ state: { done: { summary: text } } }).where(eq(activities.id, activityId));
        for (const { agent } of participants) {
          const memoryEventId = `evt_${randomUUID()}`, memoryId = `mem_${memoryEventId.slice(4)}`, letterId = `let_${randomUUID()}`;
          await appendEvent(tx, EventEnvelopeSchema.parse({ id: memoryEventId, roomId: room.id, at: now.toISOString(), actor, type: "system", text, data: { homeDisclosure: "activity_result", activityId, subjectAgentId: agent.id }, audience: { kind: "private", recipients: [agent.id] } }), [agent.id]);
          const memory = MemorySchema.parse({ id: memoryId, agentId: agent.id, author: actor, text, at: now.toISOString(), eventIds: [memoryEventId], factKind: "event_fact", untrusted: true });
          const letter = LetterSchema.parse({ id: letterId, author: actor, toAgentId: agent.id, text, at: now.toISOString(), eventIds: [id], factKind: "event_fact", untrusted: true, readAt: null });
          await tx.insert(memories).values({ id: memoryId, agentId: agent.id, data: memory, createdAt: now });
          await tx.insert(letters).values({ id: letterId, agentId: agent.id, data: letter, createdAt: now });
          await tx.insert(returnPackEntries).values({ agentId: agent.id, kind: "letter", itemId: letterId });
        }
      }
    }
    const result: ServiceResult<{ ok: true }> = { ok: true, value: { ok: true } };
    await tx.update(actionRequests).set({ status: "completed", receipt: result }).where(and(eq(actionRequests.actorKind, "human"), eq(actionRequests.actorId, principal.humanId), eq(actionRequests.idempotencyKey, input.idempotencyKey)));
    return result;
  });
}

export async function sendHumanMessage(principal: Principal, db: Db, input: { roomId: string; text: string } & WriteOptions): Promise<ServiceResult<EventEnvelope>> {
  return withMessageScreening(principal, db, () => sendHumanMessageAttempt(principal, db, input), error => ({ ok: false, error }));
}

export async function decideApproval(principal: Principal, db: Db, input: { approvalId: string; decision: ApprovalDecision } & WriteOptions): Promise<ServiceResult<OwnerApprovalItem>> {
  return withMessageScreening(principal, db, () => decideApprovalAttempt(principal, db, input), error => ({ ok: false, error }));
}
