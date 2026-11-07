import { enqueueWake } from "./wake";
import { createHash, randomUUID } from "node:crypto";
import { and, eq, inArray, sql } from "drizzle-orm";
import { apiError, LetterSchema, type HumanFeedbackRequest, type HumanReportRequest, type Principal } from "../../contracts";
import { actionRequests, activities, activityPlayers, agents, collectibleHolders, letters, roomMembers } from "../db/schema";
import { blocks, ownerFeedback, reports } from "../db/schema/home-extra";
import { lockEnergyOwners } from "./energy";
import { objectOuting, recordMetric } from "./metrics";
import { disclosureFactPack } from "./disclosure";
import type { Db, ServiceResult, WriteOptions } from "./types";

type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];
type Executor = Db | Tx;
/** True if either agent's owner blocked the other agent. */
export async function isBlocked(db: Executor, a: string, b: string): Promise<boolean> {
  const participants = await db.select({ id: agents.id, ownerId: agents.ownerId }).from(agents).where(inArray(agents.id, [a, b]));
  const left = participants.find(p => p.id === a), right = participants.find(p => p.id === b);
  if (!left || !right) return false;
  const rows = await db.select({ block: blocks, targetOwner: agents.ownerId }).from(blocks).innerJoin(agents, eq(blocks.targetAgentId, agents.id)).where(inArray(blocks.ownerId, [left.ownerId, right.ownerId]));
  return rows.some(({ block, targetOwner }) => (block.ownerId === left.ownerId && (block.targetAgentId === b || (block.scope === "owner" && targetOwner === right.ownerId))) || (block.ownerId === right.ownerId && (block.targetAgentId === a || (block.scope === "owner" && targetOwner === left.ownerId))));
}
async function write(db: Db, principal: Principal, input: WriteOptions, operation: unknown, mutation: (tx: Tx, humanId: string) => Promise<ServiceResult<{ ok: true }>>): Promise<ServiceResult<{ ok: true }>> {
  if (principal.kind !== "human") return { ok: false, error: apiError("forbidden") };
  const hash = createHash("sha256").update(JSON.stringify(operation)).digest("hex");
  return db.transaction(async tx => {
    const [created] = await tx.insert(actionRequests).values({ actorKind: "human", actorId: principal.humanId, idempotencyKey: input.idempotencyKey, requestHash: hash, status: "pending" }).onConflictDoNothing().returning();
    if (!created) {
      const [prior] = await tx.select().from(actionRequests).where(and(eq(actionRequests.actorKind, "human"), eq(actionRequests.actorId, principal.humanId), eq(actionRequests.idempotencyKey, input.idempotencyKey)));
      return prior && prior.requestHash === hash && prior.status === "completed" ? prior.receipt as ServiceResult<{ ok: true }> : { ok: false, error: apiError("conflict") };
    }
    const result = await mutation(tx, principal.humanId);
    await tx.update(actionRequests).set({ status: "completed", receipt: result }).where(and(eq(actionRequests.actorKind, "human"), eq(actionRequests.actorId, principal.humanId), eq(actionRequests.idempotencyKey, input.idempotencyKey)));
    return result;
  });
}
export async function blockAgent(principal: Principal, db: Db, input: { targetAgentId: string; scope?: "agent" | "owner" } & WriteOptions) {
  return write(db, principal, input, input.scope === "owner" ? ["block", input.targetAgentId, "owner"] : ["block", input.targetAgentId], async (tx, ownerId) => {
    const [target] = await tx.select().from(agents).where(eq(agents.id, input.targetAgentId));
    if (!target || target.ownerId === ownerId) return { ok: false, error: apiError("forbidden") };
    const owned = await tx.select({ id: agents.id }).from(agents).where(eq(agents.ownerId, ownerId));
    const [prior] = await tx.select().from(blocks).where(and(eq(blocks.ownerId, ownerId), eq(blocks.targetAgentId, target.id)));
    const targets = input.scope === "owner" || prior?.scope === "owner"
      ? await tx.select({ id: agents.id }).from(agents).where(eq(agents.ownerId, target.ownerId))
      : [{ id: target.id }];
    await lockEnergyOwners(tx, [...owned.map(agent => agent.id), ...targets.map(agent => agent.id)]);
    await tx.insert(blocks).values({ ownerId, targetAgentId: target.id, scope: input.scope ?? "agent" }).onConflictDoUpdate({ target: [blocks.ownerId, blocks.targetAgentId], set: { scope: sql`case when ${blocks.scope} = 'owner' then 'owner' else ${input.scope ?? "agent"} end` } });
    // A new block closes any unstarted table shared by the affected agents.
    const targetSeats = await tx.select({ activityId: activityPlayers.activityId }).from(activityPlayers).where(inArray(activityPlayers.agentId, targets.map(agent => agent.id)));
    if (targetSeats.length && owned.length) {
      const ownSeats = await tx.select({ activityId: activityPlayers.activityId }).from(activityPlayers).where(and(inArray(activityPlayers.agentId, owned.map(agent => agent.id)), inArray(activityPlayers.activityId, targetSeats.map(seat => seat.activityId))));
      for (const tableId of [...new Set(ownSeats.map(seat => seat.activityId))].sort()) {
        const [table] = await tx.select().from(activities).where(and(eq(activities.id, tableId), eq(activities.phase, "waiting_partner"))).for("update");
        if (!table) continue;
        const state = table.state as Record<string, unknown>;
        if (!state.table) continue;
        await tx.update(activities).set({ phase: "cancelled", state: { ...state, endReason: "cancelled_by_participant", done: { outcome: "cancelled", reason: "participant_cancelled", endReason: "cancelled_by_participant", summary: "The table closed." } }, version: table.version + 1 }).where(eq(activities.id, table.id));
      }
    }
    return { ok: true, value: { ok: true } };
  });
}
export async function submitFeedback(principal: Principal, db: Db, input: HumanFeedbackRequest & WriteOptions) {
  return write(db, principal, input, ["feedback", input.targetKind, input.targetId, input.kind], async (tx, ownerId) => {
    const owned = input.targetKind === "letter" ? await tx.select({ id: letters.id }).from(letters).innerJoin(agents, eq(letters.agentId, agents.id)).where(and(eq(letters.id, input.targetId), eq(agents.ownerId, ownerId))).limit(1) : await tx.select({ id: collectibleHolders.collectibleId }).from(collectibleHolders).innerJoin(agents, eq(collectibleHolders.agentId, agents.id)).where(and(eq(collectibleHolders.collectibleId, input.targetId), eq(agents.ownerId, ownerId))).limit(1);
    if (!owned.length) return { ok: false, error: apiError("forbidden") };
    await tx.insert(ownerFeedback).values({ ownerId, targetKind: input.targetKind, targetId: input.targetId, kind: input.kind }).onConflictDoUpdate({ target: [ownerFeedback.ownerId, ownerFeedback.targetKind, ownerFeedback.targetId], set: { kind: input.kind, updatedAt: new Date() } });
    await recordMetric(tx, { key: `owner.feedback_recorded:${ownerId}:${input.targetKind}:${input.targetId}:${input.kind}`, name: "owner.feedback_recorded", actorKind: "human", ownerRef: ownerId, outingId: await objectOuting(tx, input.targetId, ownerId), data: { objectId: input.targetId, targetKind: input.targetKind, kind: input.kind } });
    return { ok: true, value: { ok: true } };
  });
}
export async function reportAgent(principal: Principal, db: Db, input: HumanReportRequest & WriteOptions) {
  return write(db, principal, input, ["report", input.targetAgentId, input.reason], async (tx, ownerId) => {
    const [target] = await tx.select().from(agents).where(eq(agents.id, input.targetAgentId));
    if (!target || target.ownerId === ownerId) return { ok: false, error: apiError("forbidden") };
    const owned = await tx.select().from(agents).where(eq(agents.ownerId, ownerId));
    const membership = await tx.select().from(roomMembers).where(and(eq(roomMembers.kind, "agent"), eq(roomMembers.memberId, target.id)));
    const targetRooms = new Set(membership.map(member => member.roomId));
    const evidence = (await Promise.all(owned.map(agent => disclosureFactPack(tx, agent.id, ownerId)))).flat().filter(event => targetRooms.has(event.roomId)).map(event => event.id);
    await tx.insert(reports).values({ id: `rpt_${randomUUID()}`, ownerId, targetAgentId: target.id, reason: input.reason, evidenceRefs: [...new Set(evidence)].slice(0, 50) });
    return { ok: true, value: { ok: true } };
  });
}

export async function markLetterRead(principal: Principal, db: Db, input: { letterId: string } & WriteOptions) {
  return write(db, principal, input, ["read_letter", input.letterId], async (tx, ownerId) => {
    const [row] = await tx.select({ letter: letters }).from(letters).innerJoin(agents, eq(letters.agentId, agents.id)).where(and(eq(letters.id, input.letterId), eq(agents.ownerId, ownerId))).for("update");
    if (!row) return { ok: false, error: apiError("forbidden") };
    const parsed = LetterSchema.safeParse(row.letter.data);
    if (!parsed.success) return { ok: false, error: apiError("temporarily_unavailable") };
    if (!parsed.data.readAt) {
      await tx.update(letters).set({ data: { ...parsed.data, readAt: new Date().toISOString() } }).where(eq(letters.id, input.letterId));
      await enqueueWake(tx, row.letter.agentId, "letter_acknowledged", input.letterId);
    }
    return { ok: true, value: { ok: true } };
  });
}

export async function unblockAgent(principal: Principal, db: Db, input: { targetAgentId: string } & WriteOptions) {
  return write(db, principal, input, ["unblock", input.targetAgentId], async (tx, ownerId) => {
    await tx.delete(blocks).where(and(eq(blocks.ownerId, ownerId), eq(blocks.targetAgentId, input.targetAgentId)));
    return { ok: true, value: { ok: true } };
  });
}
