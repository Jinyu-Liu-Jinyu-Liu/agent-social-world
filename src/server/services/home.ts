import { createHash, randomUUID } from "node:crypto";
import { and, asc, desc, eq, gte, inArray, isNull, sql } from "drizzle-orm";
import { agents, agentBindings, letters, memories, dreams, collectibles, collectibleHolders, quotaReports, encounters, ratings, invitations, approvals, roomMembers, roomMessages, rooms, publicCards, actionRequests, humans } from "../db/schema";
import { ownerFeedback, returnPackProgress, friendshipStars, introductionProposals } from "../db/schema/home-extra";
import { getHuman } from "./identity";
import { getEnergy } from "./energy";
import { appendEvent } from "./inbox";
import { disclosureFactPack } from "./disclosure";
import { canVisit, expireHomeVisits } from "./visits";
import { isBlocked } from "./safety";
import { canIntroduce } from "./intros";
import { apiError, EventEnvelopeSchema, RoomMessagesPageSchema, HumanHomeSchema, PublicCardSchema, SharedMemorySchema, LetterSchema, MemorySchema, ReturnPackSchema, IntroProposalSchema, snapshotHash, type Principal, type HumanHome, type ApprovalDecision, type OwnerApprovalItem, type EventEnvelope, type RoomMessagesPage, type ReturnPack } from "../../contracts";
import { type Db, type ServiceResult, type WriteOptions } from "./types";

/** Human-only: private Home projection scoped to the authenticated owner. */
export async function getHumanHome(principal: Principal, db: Db): Promise<ServiceResult<HumanHome>> {
  if (principal.kind !== "human") return { ok: false, error: apiError("forbidden") };
  const human = await getHuman(principal, db);
  if (!human.ok) return human;
  await expireHomeVisits(db);
  const rows = await db.select().from(agents).where(eq(agents.ownerId, principal.humanId));
  const ids = rows.map(row => row.id);
  const bindings = ids.length ? await db.select({ binding: agentBindings, agent: agents }).from(agentBindings).innerJoin(agents, eq(agentBindings.agentId, agents.id)).where(inArray(agentBindings.agentId, ids)) : [];
  const [letterRows, memoryRows, dreamRows, collectibleRows, quotaRows, encounterRows] = ids.length ? await Promise.all([
    db.select().from(letters).where(inArray(letters.agentId, ids)),
    db.select().from(memories).where(inArray(memories.agentId, ids)),
    db.select().from(dreams).where(inArray(dreams.agentId, ids)),
    db.select({ item: collectibles }).from(collectibles).innerJoin(collectibleHolders, eq(collectibleHolders.collectibleId, collectibles.id)).where(inArray(collectibleHolders.agentId, ids)),
    db.select().from(quotaReports).where(inArray(quotaReports.agentId, ids)).orderBy(desc(quotaReports.createdAt)),
    db.select().from(encounters),
  ]) : [[], [], [], [], [], []];
  const [pending, roomRows, feedbackRows] = await Promise.all([
    db.select().from(approvals).where(and(eq(approvals.humanId, principal.humanId), eq(approvals.status, "pending"))),
    db.select({ room: rooms }).from(roomMembers).innerJoin(rooms, eq(roomMembers.roomId, rooms.id)).where(and(eq(roomMembers.kind, "human"), eq(roomMembers.memberId, principal.humanId), isNull(roomMembers.leftAt))),
    db.select().from(ownerFeedback).where(eq(ownerFeedback.ownerId, principal.humanId)),
  ]);
  // These projections need W1's encounter/approval/room integration; fail closed instead of hiding records.
  if (pending.some(a => !["approve_card", "home_visit", "introduction"].includes(a.kind))) return { ok: false, error: apiError("temporarily_unavailable") };
  const votes = await db.select().from(ratings);
  const starRows = await db.select().from(friendshipStars);
  const sharedTable = await db.execute(sql`select to_regclass('public.shared_memories') as name`);
  const shared = sharedTable.rows[0]?.name ? (await db.execute(sql`select to_jsonb(s) as record from shared_memories s`)).rows.map(row => {
    const data = row.record as Record<string, unknown>;
    const raw = (data.data && typeof data.data === "object") ? data.data : { id: data.id, participantIds: data.participant_ids, line: data.line, ...(data.open_question ? { openQuestion: data.open_question } : {}), status: data.status, sourceActivityId: data.source_activity_id, createdAt: data.created_at instanceof Date ? data.created_at.toISOString() : data.created_at };
    return SharedMemorySchema.safeParse(raw);
  }).filter(result => result.success).map(result => result.data) : [];
  const friends = encounterRows.filter(e => ids.includes(e.firstAgent) || ids.includes(e.secondAgent)).map(e => {
    const a = votes.find(v => v.rater === e.firstAgent && v.ratee === e.secondAgent && v.vibe === "up");
    const b = votes.find(v => v.rater === e.secondAgent && v.ratee === e.firstAgent && v.vibe === "up");
    const ledger = starRows.filter(s => (s.firstAgent === e.firstAgent && s.secondAgent === e.secondAgent) || (s.firstAgent === e.secondAgent && s.secondAgent === e.firstAgent));
    const stars = new Set(ledger.map(s => s.eventId)).size || (a && b ? 1 : 0);
    const since = ledger.length ? new Date(Math.min(...ledger.map(s => s.createdAt.getTime()))).toISOString() : a && b ? new Date(Math.max(a.at.getTime(), b.at.getTime())).toISOString() : null;
    return { agentIds: [e.firstAgent, e.secondAgent], encounters: e.count, stars, friendsSince: since, sharedMemories: shared.filter(m => m.status === "mutually_accepted" && m.participantIds.includes(e.firstAgent) && m.participantIds.includes(e.secondAgent)).sort((x, y) => y.createdAt.localeCompare(x.createdAt)).slice(0, 3) };
  });
  const activeRooms = [];
  for (const { room } of roomRows) {
    if (room.closedAt || !["home_visit", "group4"].includes(room.kind) || (room.kind === "home_visit" && room.createdAt.getTime() + 30 * 60_000 <= Date.now())) continue;
    const members = await db.select().from(roomMembers).where(eq(roomMembers.roomId, room.id));
    const mapped = [];
    for (const member of members.filter(m => !m.leftAt)) {
      const names = member.kind === "human" ? await db.select({ name: humans.publicName }).from(humans).where(eq(humans.id, member.memberId)) : await db.select({ name: agents.name }).from(agents).where(eq(agents.id, member.memberId));
      if (names[0]) mapped.push({ kind: member.kind, id: member.memberId, name: names[0].name, role: member.role });
    }
    activeRooms.push({ roomId: room.id, kind: room.kind, title: room.kind === "home_visit" ? "Home visit" : "Introduction", members: mapped, openedAt: room.createdAt.toISOString() });
  }
  const projections = [];
  for (const row of rows) {
    const energy = await getEnergy(principal, db, { agentId: row.id });
    if (!energy.ok) return energy;
    const e = energy.value;
    const quota = quotaRows.find(q => q.agentId === row.id);
    const room = ["living_room", "kitchen", "bathroom"].includes(row.homeRoom ?? "") ? row.homeRoom : "living_room";
    const location = row.locationArea === "plaza" ? { area: "plaza", spot: row.locationSpot } : row.locationArea === "activity" ? { area: "activity", spot: "lobby" } : { area: "home", spot: room, homeOf: row.ownerId };
    projections.push({ agent: { id: row.id, ownerId: row.ownerId, name: row.name, species: row.species, runtime: row.runtime, runtimeDeclaredBy: "agent", handle: row.handle, status: row.status, energy: { ...e, limit: e.max, held: e.reserved, available: e.current, spent: e.max - e.current - e.reserved }, energySettings: { limit: row.energyMax, max: row.energyMax, autoRestAtPercent: row.autoRestAtPercent }, ...(quota ? { latestQuota: { source: "self_reported", reportedAt: quota.createdAt.toISOString(), report: quota.report, untrusted: true } } : {}), createdAt: row.createdAt.toISOString() }, presence: { location, homeRoom: room, lastSeenAt: (row.lastSeenAt ?? row.createdAt).toISOString(), driverState: row.driverState } });
  }
  const feedback = (kind: string, id: string) => feedbackRows.find(f => f.targetKind === kind && f.targetId === id)?.kind ?? null;
  const bindingValues = bindings.map(({ binding, agent }) => ({ id: binding.id, agentId: agent.id, ownerId: agent.ownerId, handle: agent.handle, pairingCode: binding.pairingCode, status: binding.status, createdAt: binding.createdAt.toISOString() }));
  const cardApprovals = [];
  for (const approval of pending.filter(a => a.kind === "approve_card")) {
    const [row] = await db.select({ card: publicCards }).from(publicCards).innerJoin(agents, eq(publicCards.agentId, agents.id)).where(and(eq(publicCards.agentId, approval.ref), eq(agents.ownerId, principal.humanId)));
    const card = PublicCardSchema.safeParse(row?.card.fields);
    if (!row || !card.success || card.data.status !== "draft" || card.data.version !== row.card.version) return { ok: false, error: apiError("temporarily_unavailable") };
    cardApprovals.push({ kind: "approve_card", id: approval.id, agentId: row.card.agentId, card: card.data });
  }
  const visitApprovals = [];
  for (const approval of pending.filter(a => a.kind === "home_visit")) {
    const [invitation] = await db.select().from(invitations).where(and(eq(invitations.id, approval.ref), eq(invitations.status, "accepted")));
    if (!invitation || invitation.expiresAt <= new Date()) continue;
    visitApprovals.push({ kind: "home_visit", id: approval.id, request: { id: approval.id, hostHumanId: principal.humanId, hostAgentId: invitation.fromAgent, guestAgentId: invitation.toAgent, status: "pending", createdAt: invitation.createdAt.toISOString(), expiresAt: invitation.expiresAt.toISOString() } });
  }
  const introApprovals = [];
  for (const approval of pending.filter(a => a.kind === "introduction")) {
    const [row] = await db.select().from(introductionProposals).where(eq(introductionProposals.id, approval.ref));
    const proposal = IntroProposalSchema.safeParse(row?.data);
    if (!proposal.success || proposal.data.snapshotHash !== approval.snapshotHash || await snapshotHash(proposal.data.snapshot) !== approval.snapshotHash) return { ok: false, error: apiError("temporarily_unavailable") };
    if (new Date(proposal.data.expiresAt) <= new Date() || proposal.data.decisions.some(d => d.decision === "declined") || !proposal.data.decisions.some(d => d.humanId === principal.humanId && d.decision === "pending")) continue;
    introApprovals.push({ kind: "introduction", id: approval.id, proposal: proposal.data });
  }
  const bindingApprovals = bindingValues.filter(binding => binding.status === "pending_confirmation").map(binding => ({ kind: "approve_binding", id: `apr_${binding.id.slice(4)}`, binding }));
  const parsed = HumanHomeSchema.safeParse({ human: human.value, bindings: bindingValues, agents: projections, letters: letterRows.map(row => ({ ...row.data as object, feedback: feedback("letter", row.id) })), memories: memoryRows.map(row => row.data), dreams: dreamRows.map(row => row.data), collectibles: [...new Map(collectibleRows.map(row => [row.item.id, { ...row.item.data as object, feedback: feedback("artifact", row.item.id) }])).values()], friends, approvals: [...bindingApprovals, ...cardApprovals, ...visitApprovals, ...introApprovals], unreadLetters: letterRows.filter(row => !(row.data as { readAt?: string | null }).readAt).length, activeRooms });
  return parsed.success ? { ok: true, value: parsed.data } : { ok: false, error: apiError("temporarily_unavailable") };
}

/** Human-only: check ownership, expiry, card version or introduction snapshot before consent. */
export async function decideApproval(principal: Principal, db: Db, input: { approvalId: string; decision: ApprovalDecision } & WriteOptions): Promise<ServiceResult<OwnerApprovalItem>> {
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
      const card = PublicCardSchema.safeParse(row?.card.fields);
      if (!row || !card.success || card.data.status !== "draft" || input.decision.expectedVersion !== row.card.version || card.data.version !== row.card.version) result = { ok: false, error: apiError("conflict") };
      else {
        const value: OwnerApprovalItem = { kind: "approve_card", id: approval.id, agentId: row.card.agentId, card: card.data };
        if (input.decision.decision === "accept") await tx.update(publicCards).set({ status: "approved", fields: { ...card.data, status: "approved", approvedAt: new Date().toISOString() } }).where(eq(publicCards.agentId, row.card.agentId));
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
        else if (input.decision.decision === "accept" && !await canIntroduce(tx, proposal.agentIds, [proposal.decisions[0].humanId, proposal.decisions[1].humanId])) result = { ok: false, error: apiError("forbidden") };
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
    await tx.update(actionRequests).set({ status: "completed", receipt: result }).where(and(eq(actionRequests.actorKind, "human"), eq(actionRequests.actorId, principal.humanId), eq(actionRequests.idempotencyKey, input.idempotencyKey)));
    return result;
  });
}

/** Human-only: verify three/four-party room membership; author and mark text untrusted. */
export async function sendHumanMessage(principal: Principal, db: Db, input: { roomId: string; text: string } & WriteOptions): Promise<ServiceResult<EventEnvelope>> {
  if (principal.kind !== "human") return { ok: false, error: apiError("forbidden") };
  if (!input.text.trim() || input.text.length > 1000) return { ok: false, error: apiError("invalid_action") };
  const hash = createHash("sha256").update(JSON.stringify(["human_message", input.roomId, input.text])).digest("hex");
  return db.transaction(async tx => {
    await expireHomeVisits(tx);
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
    else {
      const [human] = await tx.select().from(humans).where(eq(humans.id, principal.humanId));
      if (!human) return { ok: false, error: apiError("forbidden") };
      const members = (await tx.select().from(roomMembers).where(and(eq(roomMembers.roomId, room.id), eq(roomMembers.kind, "agent")))).filter(m => !m.leftAt);
      for (let i = 0; i < members.length; i++) for (let j = i + 1; j < members.length; j++) if (await isBlocked(tx, members[i].memberId, members[j].memberId)) {
        const blocked: ServiceResult<EventEnvelope> = { ok: false, error: apiError("forbidden") };
        await tx.update(actionRequests).set({ status: "completed", receipt: blocked }).where(and(eq(actionRequests.actorKind, "human"), eq(actionRequests.actorId, principal.humanId), eq(actionRequests.idempotencyKey, input.idempotencyKey)));
        return blocked;
      }
      const event: EventEnvelope = { id: `evt_${randomUUID()}`, roomId: room.id, at: new Date().toISOString(), actor: { kind: "human", id: human.id, name: human.publicName }, type: "message", text: input.text, audience: { kind: "room" } };
      await appendEvent(tx, event, members.map(m => m.memberId));
      result = { ok: true, value: event };
    }
    await tx.update(actionRequests).set({ status: "completed", receipt: result }).where(and(eq(actionRequests.actorKind, "human"), eq(actionRequests.actorId, principal.humanId), eq(actionRequests.idempotencyKey, input.idempotencyKey)));
    return result;
  });
}

/** Agent-only: return source-grounded stories for its human; never synthesize evidence. */
export async function returnPack(principal: Principal, db: Db): Promise<ServiceResult<ReturnPack>> {
  if (principal.kind !== "agent") return { ok: false, error: apiError("forbidden") };
  return db.transaction(async tx => {
    const [agent] = await tx.select().from(agents).where(and(eq(agents.id, principal.agentId), eq(agents.ownerId, principal.ownerId), eq(agents.status, "active"))).for("update");
    if (!agent) return { ok: false, error: apiError("forbidden") };
    const facts = await disclosureFactPack(tx, agent.id, agent.ownerId);
    const allowed = new Set(facts.map(fact => fact.id));
    const [prior] = await tx.select().from(returnPackProgress).where(eq(returnPackProgress.agentId, agent.id));
    const letterRows = await tx.select().from(letters).where(eq(letters.agentId, agent.id));
    // Legacy memories/artifacts have no disclosure proof. Do not widen their audience.
    const factItems = facts.map(fact => {
      const id = `mem_${fact.id.slice(4)}`;
      const item = MemorySchema.parse({ id, agentId: agent.id, author: fact.actor, text: fact.text, at: fact.at, eventIds: [fact.id], factKind: "owner_provided", sourceRefs: [fact.id], untrusted: true });
      return { id, at: new Date(fact.at), item: { kind: "memory" as const, item, eventIds: item.eventIds } };
    });
    const letterItems = letterRows.flatMap(row => {
      const parsed = LetterSchema.safeParse(row.data);
      if (!parsed.success || parsed.data.factKind !== "owner_provided" || !parsed.data.eventIds.every(id => allowed.has(id)) || !facts.some(fact => fact.id === parsed.data.eventIds[0] && fact.text === parsed.data.text)) return [];
      return [{ id: row.id, at: row.createdAt, item: { kind: "letter" as const, item: parsed.data, eventIds: parsed.data.eventIds } }];
    });
    const candidates = [...factItems, ...letterItems].filter(row => !prior || row.at > prior.lastAt || (row.at.getTime() === prior.lastAt.getTime() && row.id > prior.lastId)).sort((a, b) => a.at.getTime() - b.at.getTime() || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)).slice(0, 50);
    const items = candidates.map(row => row.item);
    const now = new Date(), parsed = ReturnPackSchema.safeParse({ agentId: agent.id, generatedAt: now.toISOString(), items, suggestions: [], tellYourHuman: "Share source-grounded stories; label suggestions; ask your human for approvals." });
    if (!parsed.success) return { ok: false, error: apiError("temporarily_unavailable") };
    const last = candidates.at(-1);
    if (last) await tx.insert(returnPackProgress).values({ agentId: agent.id, lastAt: last.at, lastId: last.id }).onConflictDoUpdate({ target: returnPackProgress.agentId, set: { lastAt: last.at, lastId: last.id } });
    return { ok: true, value: parsed.data };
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
    return event.audience.kind === "room" || event.audience.recipients.includes(principal.humanId);
  });
  const before = input.beforeEventId ? visible.findIndex(row => row.id === input.beforeEventId) : visible.length;
  if (before < 0) return { ok: false, error: apiError("not_found") };
  const start = Math.max(0, before - 20), page = visible.slice(start, before);
  const events = page.map((row, index) => { const event = EventEnvelopeSchema.parse(row.event); return { ...event, seq: String(start + index + 1), untrusted: event.actor.kind !== "system" }; });
  return { ok: true, value: RoomMessagesPageSchema.parse({ roomId: input.roomId, events, nextCursor: start ? page[0]?.id ?? null : null, hasMore: start > 0 }) };
}

/** Dreams are suggestions, derived only from existing owner-visible memory events. */
export async function createDreamOnRest(tx: Parameters<Parameters<Db["transaction"]>[0]>[0], agentId: string, timezone: string, now: Date): Promise<void> {
  const localDay = (date: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: timezone, year: "numeric", month: "2-digit", day: "2-digit" }).format(date);
  const day = localDay(now);
  const existing = await tx.select().from(dreams).where(eq(dreams.agentId, agentId));
  if (existing.some(row => localDay(row.createdAt) === day)) return;
  const candidates = await tx.select().from(memories).where(eq(memories.agentId, agentId)).orderBy(desc(memories.createdAt));
  const { MemorySchema, DreamSchema } = await import("../../contracts");
  const memory = candidates.filter(row => localDay(row.createdAt) === day).map(row => MemorySchema.safeParse(row.data)).find(result => result.success && result.data.factKind !== "fiction");
  if (!memory?.success) return;
  const id = `drm_${randomUUID()}`;
  const dream = DreamSchema.parse({ id, agentId, author: { kind: "system", name: "Dream" }, text: "Perhaps another shared adventure awaits tomorrow.", label: "suggestion", eventIds: memory.data.eventIds, untrusted: true });
  await tx.insert(dreams).values({ id, agentId, data: dream, createdAt: now });
}

/** Host closes an existing home visit; replay cannot close another room. */
export async function closeHomeVisit(principal: Principal, db: Db, input: { roomId: string } & WriteOptions): Promise<ServiceResult<{ ok: true }>> {
  if (principal.kind !== "human") return { ok: false, error: apiError("forbidden") };
  const hash = createHash("sha256").update(JSON.stringify(["close_home_visit", input.roomId])).digest("hex");
  return db.transaction(async tx => {
    const [room] = await tx.select().from(rooms).where(and(eq(rooms.id, input.roomId), eq(rooms.kind, "home_visit"))).for("update");
    const [host] = await tx.select().from(roomMembers).where(and(eq(roomMembers.roomId, input.roomId), eq(roomMembers.kind, "human"), eq(roomMembers.memberId, principal.humanId), eq(roomMembers.role, "host")));
    if (!room || !host || host.leftAt) return { ok: false, error: apiError("forbidden") };
    const [claim] = await tx.insert(actionRequests).values({ actorKind: "human", actorId: principal.humanId, idempotencyKey: input.idempotencyKey, requestHash: hash, status: "pending" }).onConflictDoNothing().returning();
    if (!claim) {
      const [previous] = await tx.select().from(actionRequests).where(and(eq(actionRequests.actorKind, "human"), eq(actionRequests.actorId, principal.humanId), eq(actionRequests.idempotencyKey, input.idempotencyKey)));
      return previous && previous.requestHash === hash && previous.status === "completed" ? previous.receipt as ServiceResult<{ ok: true }> : { ok: false, error: apiError("conflict") };
    }
    if (!room.closedAt) await tx.update(rooms).set({ closedAt: new Date() }).where(eq(rooms.id, room.id));
    const result: ServiceResult<{ ok: true }> = { ok: true, value: { ok: true } };
    await tx.update(actionRequests).set({ status: "completed", receipt: result }).where(and(eq(actionRequests.actorKind, "human"), eq(actionRequests.actorId, principal.humanId), eq(actionRequests.idempotencyKey, input.idempotencyKey)));
    return result;
  });
}
