import { createHash } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { apiError, type Principal } from "../../contracts";
import { actionRequests, agents, collectibleHolders } from "../db/schema";
import type { Db, ServiceResult, WriteOptions } from "./types";

export type Placement = "living_room" | "kitchen" | "bathroom";
export async function getDecorations(principal: Principal, db: Db) {
  if (principal.kind !== "human") return { ok: false as const, error: apiError("forbidden") };
  const rows = await db.select({ id: collectibleHolders.collectibleId, placement: collectibleHolders.placement }).from(collectibleHolders).innerJoin(agents, eq(agents.id, collectibleHolders.agentId)).where(eq(agents.ownerId, principal.humanId));
  return { ok: true as const, value: rows };
}
export async function moveDecoration(principal: Principal, db: Db, input: { id: string; placement: Placement } & WriteOptions): Promise<ServiceResult<{ ok: true }>> {
  if (principal.kind !== "human") return { ok: false, error: apiError("forbidden") };
  const hash = createHash("sha256").update(JSON.stringify(["move_decoration", input.id, input.placement])).digest("hex");
  return db.transaction(async tx => {
    const owned = await tx.select({ agentId: collectibleHolders.agentId }).from(collectibleHolders).innerJoin(agents, eq(agents.id, collectibleHolders.agentId)).where(and(eq(agents.ownerId, principal.humanId), eq(collectibleHolders.collectibleId, input.id)));
    if (!owned.length) return { ok: false, error: apiError("forbidden") };
    const [claim] = await tx.insert(actionRequests).values({ actorKind: "human", actorId: principal.humanId, idempotencyKey: input.idempotencyKey, requestHash: hash, status: "pending" }).onConflictDoNothing().returning();
    if (!claim) {
      const [previous] = await tx.select().from(actionRequests).where(and(eq(actionRequests.actorKind, "human"), eq(actionRequests.actorId, principal.humanId), eq(actionRequests.idempotencyKey, input.idempotencyKey)));
      return previous && previous.requestHash === hash && previous.status === "completed" ? previous.receipt as ServiceResult<{ ok: true }> : { ok: false, error: apiError("conflict") };
    }
    for (const row of owned) await tx.update(collectibleHolders).set({ placement: input.placement }).where(and(eq(collectibleHolders.agentId, row.agentId), eq(collectibleHolders.collectibleId, input.id)));
    const result = { ok: true as const, value: { ok: true as const } };
    await tx.update(actionRequests).set({ status: "completed", receipt: result }).where(and(eq(actionRequests.actorKind, "human"), eq(actionRequests.actorId, principal.humanId), eq(actionRequests.idempotencyKey, input.idempotencyKey)));
    return result;
  });
}
