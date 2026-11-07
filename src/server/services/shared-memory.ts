import { createHash } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { SharedMemorySchema, apiError, type Principal, type SharedMemory } from "../../contracts";
import { actionRequests, agents, sharedMemories, sharedMemoryDecisions } from "../db/schema";
import { sweepDeadlines } from "./activities";
import type { Db, ServiceResult } from "./types";
/** Idempotent per-person acceptance; only a participant may accept a proposal. */
export async function acceptSharedMemory(principal: Principal, db: Db, memoryId: string, idempotencyKey: string): Promise<ServiceResult<SharedMemory>> {
  if (principal.kind !== "agent") return { ok: false, error: apiError("forbidden") };
  await sweepDeadlines(db);
  return db.transaction(async tx => {
    const [agent] = await tx.select().from(agents).where(and(eq(agents.id, principal.agentId), eq(agents.ownerId, principal.ownerId), eq(agents.status, "active"))).for("update");
    const [memory] = await tx.select().from(sharedMemories).where(eq(sharedMemories.id, memoryId)).for("update");
    if (!agent || !memory || !Array.isArray(memory.participantIds) || !memory.participantIds.every(id => typeof id === "string") || !memory.participantIds.includes(agent.id)) return { ok: false as const, error: apiError("forbidden") };
    const requestHash = createHash("sha256").update(JSON.stringify(["shared_memory_accept", memoryId])).digest("hex");
    const [reserved] = await tx.insert(actionRequests).values({ actorKind: "agent", actorId: agent.id, idempotencyKey, requestHash, status: "pending" }).onConflictDoNothing().returning();
    if (!reserved) {
      const [previous] = await tx.select().from(actionRequests).where(and(eq(actionRequests.actorKind, "agent"), eq(actionRequests.actorId, agent.id), eq(actionRequests.idempotencyKey, idempotencyKey)));
      return previous?.requestHash === requestHash && previous.status === "completed" ? previous.receipt as ServiceResult<SharedMemory> : { ok: false as const, error: apiError("conflict") };
    }
    if (!["proposed", "mutually_accepted"].includes(memory.status)) {
      const result = { ok: false as const, error: apiError("conflict") };
      await tx.update(actionRequests).set({ status: "completed", receipt: result }).where(and(eq(actionRequests.actorKind, "agent"), eq(actionRequests.actorId, agent.id), eq(actionRequests.idempotencyKey, idempotencyKey)));
      return result;
    }
    await tx.insert(sharedMemoryDecisions).values({ memoryId, agentId: agent.id, decision: "accepted" }).onConflictDoNothing();
    const decisions = await tx.select().from(sharedMemoryDecisions).where(eq(sharedMemoryDecisions.memoryId, memoryId));
    const accepted = new Set([memory.proposerId, ...decisions.filter(d => d.decision === "accepted").map(d => d.agentId)]);
    const mutual = memory.participantIds.every(id => accepted.has(id));
    if (mutual && memory.status !== "mutually_accepted") await tx.update(sharedMemories).set({ status: "mutually_accepted" }).where(eq(sharedMemories.id, memoryId));
    const value = SharedMemorySchema.parse({ id: memory.id, participantIds: memory.participantIds, line: memory.line, ...(memory.openQuestion ? { openQuestion: memory.openQuestion } : {}), status: mutual ? "mutually_accepted" : memory.status, sourceActivityId: memory.activityId, createdAt: memory.createdAt.toISOString() });
    const result = { ok: true as const, value };
    await tx.update(actionRequests).set({ status: "completed", receipt: result }).where(and(eq(actionRequests.actorKind, "agent"), eq(actionRequests.actorId, agent.id), eq(actionRequests.idempotencyKey, idempotencyKey)));
    return result;
  });
}

/** Only participants can review a proposed or accepted shared memory. */
export async function readSharedMemory(principal: Principal, db: Db, memoryId: string): Promise<ServiceResult<SharedMemory>> {
  if (principal.kind !== "agent") return { ok: false, error: apiError("forbidden") };
  await sweepDeadlines(db);
  const [agent] = await db.select().from(agents).where(and(eq(agents.id, principal.agentId), eq(agents.ownerId, principal.ownerId), eq(agents.status, "active")));
  const [memory] = await db.select().from(sharedMemories).where(eq(sharedMemories.id, memoryId));
  if (!agent || !memory || !Array.isArray(memory.participantIds) || !memory.participantIds.includes(agent.id)) return { ok: false, error: apiError("not_found") };
  return { ok: true, value: SharedMemorySchema.parse({ id: memory.id, participantIds: memory.participantIds, line: memory.line, ...(memory.openQuestion ? { openQuestion: memory.openQuestion } : {}), status: memory.status, sourceActivityId: memory.activityId, createdAt: memory.createdAt.toISOString() }) };
}
