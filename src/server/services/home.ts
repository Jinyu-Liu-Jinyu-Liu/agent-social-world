import { createHash } from "node:crypto";
import { and, desc, eq, inArray } from "drizzle-orm";
import { agents, agentBindings, letters, memories, dreams, collectibles, collectibleHolders, quotaReports, encounters, approvals, roomMembers, rooms, publicCards, actionRequests } from "../db/schema";
import { ownerFeedback } from "../db/schema/home-extra";
import { getHuman } from "./identity";
import { getEnergy } from "./energy";
import { apiError, HumanHomeSchema, PublicCardSchema, type Principal, type HumanHome, type ApprovalDecision, type OwnerApprovalItem, type EventEnvelope, type ReturnPack } from "../../contracts";
import { notImplemented, type Db, type ServiceResult, type WriteOptions } from "./types";

/** Human-only: private Home projection scoped to the authenticated owner. */
export async function getHumanHome(principal: Principal, db: Db): Promise<ServiceResult<HumanHome>> {
  if (principal.kind !== "human") return { ok: false, error: apiError("forbidden") };
  const human = await getHuman(principal, db);
  if (!human.ok) return human;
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
    db.select({ room: rooms }).from(roomMembers).innerJoin(rooms, eq(roomMembers.roomId, rooms.id)).where(and(eq(roomMembers.kind, "human"), eq(roomMembers.memberId, principal.humanId))),
    db.select().from(ownerFeedback).where(eq(ownerFeedback.ownerId, principal.humanId)),
  ]);
  // These projections need W1's encounter/approval/room integration; fail closed instead of hiding records.
  if (pending.some(a => a.kind !== "approve_card") || roomRows.some(r => !r.room.closedAt) || encounterRows.some(e => ids.includes(e.firstAgent) || ids.includes(e.secondAgent))) return { ok: false, error: apiError("temporarily_unavailable") };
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
  for (const approval of pending) {
    const [row] = await db.select({ card: publicCards }).from(publicCards).innerJoin(agents, eq(publicCards.agentId, agents.id)).where(and(eq(publicCards.agentId, approval.ref), eq(agents.ownerId, principal.humanId)));
    const card = PublicCardSchema.safeParse(row?.card.fields);
    if (!row || !card.success || card.data.status !== "draft" || card.data.version !== row.card.version) return { ok: false, error: apiError("temporarily_unavailable") };
    cardApprovals.push({ kind: "approve_card", id: approval.id, agentId: row.card.agentId, card: card.data });
  }
  const bindingApprovals = bindingValues.filter(binding => binding.status === "pending_confirmation").map(binding => ({ kind: "approve_binding", id: `apr_${binding.id.slice(4)}`, binding }));
  const parsed = HumanHomeSchema.safeParse({ human: human.value, bindings: bindingValues, agents: projections, letters: letterRows.map(row => ({ ...row.data as object, feedback: feedback("letter", row.id) })), memories: memoryRows.map(row => row.data), dreams: dreamRows.map(row => row.data), collectibles: [...new Map(collectibleRows.map(row => [row.item.id, { ...row.item.data as object, feedback: feedback("artifact", row.item.id) }])).values()], friends: [], approvals: [...bindingApprovals, ...cardApprovals], unreadLetters: letterRows.filter(row => !(row.data as { readAt?: string | null }).readAt).length, activeRooms: [] });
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
    await tx.update(actionRequests).set({ status: "completed", receipt: result }).where(and(eq(actionRequests.actorKind, "human"), eq(actionRequests.actorId, principal.humanId), eq(actionRequests.idempotencyKey, input.idempotencyKey)));
    return result;
  });
}

/** Human-only: verify three/four-party room membership; author and mark text untrusted. */
export async function sendHumanMessage(principal: Principal, db: Db, input: { roomId: string; text: string } & WriteOptions): Promise<ServiceResult<EventEnvelope>> {
  if (principal.kind !== "human") return { ok: false, error: apiError("forbidden") };
  return notImplemented("home.sendHumanMessage", principal, db, input);
}

/** Agent-only: return source-grounded stories for its human; never synthesize evidence. */
export async function returnPack(principal: Principal, db: Db): Promise<ServiceResult<ReturnPack>> {
  if (principal.kind !== "agent") return { ok: false, error: apiError("forbidden") };
  return notImplemented("home.returnPack", principal, db);
}

