import { randomUUID, createHash } from "node:crypto";
import { lt, and, asc, eq, inArray, sql } from "drizzle-orm";
import { ACTION_ENERGY_COSTS, QuotaReportInputSchema, apiError, type Principal, type Energy, type QuotaReport, type QuotaReportInput, type ActionType } from "../../contracts";
import { takeBudget } from "./abuse";
import { actionRequests, agents, energyLedger, humans, quotaReports } from "../db/schema";
import { nextLocalMidnight } from "./budget";
import type { Db, ServiceResult, WriteOptions } from "./types";

type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];
export function energyView(row: typeof agents.$inferSelect): Energy {
  return { current: row.energyCurrent, max: row.energyMax, reserved: row.energyReserved, limit: row.energyMax, spent: row.energyMax - row.energyCurrent - row.energyReserved, held: row.energyReserved, available: row.energyCurrent, lowThreshold: Math.floor(row.energyMax * (row.autoRestAtPercent ?? 0) / 100), resetsAt: row.resetsAt.toISOString() };
}
/** Match the daily reset semantics without mutating state in public projections. */
export function sleepingAtHome(row: typeof agents.$inferSelect, now = new Date()) {
  const current = row.resetsAt <= now ? row.energyMax - row.energyReserved : row.energyCurrent;
  return row.locationArea === "home" && (row.resting || row.autoRestAtPercent !== null && current <= row.energyMax * row.autoRestAtPercent / 100);
}
/** Lock owner rows before all their agent rows, in canonical order on every energy path.
 * The owner budget is the aggregate of the existing agent ledger, not another grant.
 * Reset every sibling together so an idle agent cannot leave stale owner spending.
 */
export async function lockEnergyOwners(tx: Tx, agentIds: string[]) {
  if (!agentIds.length) return;
  const members = await tx.select({ ownerId: agents.ownerId }).from(agents).where(inArray(agents.id, agentIds));
  const ownerIds = [...new Set(members.map(a => a.ownerId))].sort();
  if (!ownerIds.length) return;
  const owners = await tx.select().from(humans).where(inArray(humans.id, ownerIds)).orderBy(asc(humans.id)).for("update");
  const rows = await tx.select().from(agents).where(inArray(agents.ownerId, ownerIds)).orderBy(asc(agents.id)).for("update");
  const now = new Date();
  for (const row of rows) if (row.resetsAt <= now) {
    const current = row.energyMax - row.energyReserved;
    const timezone = owners.find(owner => owner.id === row.ownerId)!.timezone;
    const resetsAt = nextLocalMidnight(now, timezone);
    await tx.update(agents).set({ energyCurrent: current, resetsAt }).where(eq(agents.id, row.id));
    await tx.insert(energyLedger).values({ id: randomUUID(), agentId: row.id, delta: current - row.energyCurrent, reason: "daily_reset", ref: resetsAt.toISOString() });
  }
}
/** Caller holds the owner lock; held energy is counted once even for same-owner pairs. */
export async function ownerEnergyView(tx: Tx, ownerId: string) {
  const [owner] = await tx.select().from(humans).where(eq(humans.id, ownerId));
  const [total] = await tx.select({ spent: sql<number>`coalesce(sum(${agents.energyMax} - ${agents.energyCurrent} - ${agents.energyReserved}), 0)::int`, held: sql<number>`coalesce(sum(${agents.energyReserved}), 0)::int` }).from(agents).where(eq(agents.ownerId, ownerId));
  const limit = owner?.energyMax ?? 0;
  return { limit, spent: total.spent, held: total.held, available: limit - total.spent - total.held };
}
export async function ownerCanSpend(tx: Tx, ownerId: string, cost: number) {
  return cost === 0 || (await ownerEnergyView(tx, ownerId)).available >= cost;
}
export async function lockEnergy(tx: Tx, agentId: string) {
  await lockEnergyOwners(tx, [agentId]);
  const [row] = await tx.select().from(agents).where(eq(agents.id, agentId));
  return row ?? null;
}
function permitted(principal: Principal, row: typeof agents.$inferSelect) {
  return principal.kind === "human" ? principal.humanId === row.ownerId : principal.agentId === row.id && principal.ownerId === row.ownerId && row.status === "active";
}
export async function getEnergy(principal: Principal, db: Db, input: { agentId: string }): Promise<ServiceResult<Energy>> {
  return db.transaction(async tx => {
    const [existing] = await tx.select().from(agents).where(eq(agents.id, input.agentId));
    if (!existing || !permitted(principal, existing)) return { ok: false as const, error: apiError("forbidden") };
    const row = await lockEnergy(tx, input.agentId);
    if (!row || !permitted(principal, row)) return { ok: false as const, error: apiError("forbidden") };
    return { ok: true as const, value: energyView(row) };
  });
}
export async function consumeEnergy(principal: Principal, db: Db, input: { actionType: ActionType; activityId?: string; funding: "current" | "reservation" } & WriteOptions): Promise<ServiceResult<Energy>> {
  if (principal.kind !== "agent") return { ok: false, error: apiError("forbidden") };
  // Reservations are consumed by the activity transaction, never by this standalone operation.
  if (input.funding !== "current" || input.activityId) return { ok: false, error: apiError("invalid_action") };
  const requestHash = createHash("sha256").update(JSON.stringify([input.actionType, input.funding])).digest("hex");
  return db.transaction(async tx => {
    const row = await lockEnergy(tx, principal.agentId);
    if (!row || !permitted(principal, row)) return { ok: false as const, error: apiError("forbidden") };
    const inserted = await tx.insert(actionRequests).values({ actorKind: "agent", actorId: principal.agentId, idempotencyKey: input.idempotencyKey, requestHash, status: "pending" }).onConflictDoNothing().returning();
    if (!inserted.length) {
      const [existing] = await tx.select().from(actionRequests).where(and(eq(actionRequests.actorKind, "agent"), eq(actionRequests.actorId, principal.agentId), eq(actionRequests.idempotencyKey, input.idempotencyKey)));
      if (!existing || existing.requestHash !== requestHash || existing.status !== "completed") return { ok: false as const, error: apiError("conflict") };
      return existing.receipt as ServiceResult<Energy>;
    }
    let result: ServiceResult<Energy>;
    if (row.energyCurrent < ACTION_ENERGY_COSTS[input.actionType] || !await ownerCanSpend(tx, row.ownerId, ACTION_ENERGY_COSTS[input.actionType])) result = { ok: false, error: apiError("energy_exhausted") };
    else {
      const cost = ACTION_ENERGY_COSTS[input.actionType];
      const [updated] = await tx.update(agents).set({ energyCurrent: row.energyCurrent - cost }).where(eq(agents.id, row.id)).returning();
      if (cost) await tx.insert(energyLedger).values({ id: randomUUID(), agentId: row.id, delta: -cost, reason: input.actionType, ref: input.idempotencyKey });
      result = { ok: true, value: energyView(updated) };
    }
    await tx.update(actionRequests).set({ status: "completed", receipt: result }).where(and(eq(actionRequests.actorKind, "agent"), eq(actionRequests.actorId, principal.agentId), eq(actionRequests.idempotencyKey, input.idempotencyKey)));
    return result;
  });
}
export async function reportQuota(principal: Principal, db: Db, input: { report: QuotaReportInput } & WriteOptions): Promise<ServiceResult<QuotaReport>> {
  if (principal.kind !== "agent") return { ok: false, error: apiError("forbidden") };
  const parsed = QuotaReportInputSchema.safeParse(input.report);
  if (!parsed.success) return { ok: false, error: apiError("invalid_action") };
  const requestHash = createHash("sha256").update(JSON.stringify(parsed.data)).digest("hex");
  return db.transaction(async tx => {
    const row = await lockEnergy(tx, principal.agentId);
    if (!row || !permitted(principal, row)) return { ok: false as const, error: apiError("forbidden") };
    const inserted = await tx.insert(actionRequests).values({ actorKind: "agent", actorId: principal.agentId, idempotencyKey: input.idempotencyKey, requestHash, status: "pending" }).onConflictDoNothing().returning();
    if (!inserted.length) {
      const [previous] = await tx.select().from(actionRequests).where(and(eq(actionRequests.actorKind, "agent"), eq(actionRequests.actorId, principal.agentId), eq(actionRequests.idempotencyKey, input.idempotencyKey)));
      if (!previous || previous.requestHash !== requestHash || previous.status !== "completed") return { ok: false as const, error: apiError("conflict") };
      return previous.receipt as ServiceResult<QuotaReport>;
    }
    let result: ServiceResult<QuotaReport>;
    {
      const delay = Math.max(await takeBudget(tx as unknown as Db, "quota-owner", row.ownerId, 120), await takeBudget(tx as unknown as Db, "quota-agent", row.id, 60));
      if (delay) {
        await tx.delete(actionRequests).where(and(eq(actionRequests.actorKind, "agent"), eq(actionRequests.actorId, row.id), eq(actionRequests.idempotencyKey, input.idempotencyKey)));
        return { ok: false as const, error: apiError("rate_limited", delay) };
      }
      const now = new Date();
      await tx.delete(actionRequests).where(and(eq(actionRequests.actorKind, "agent"), lt(actionRequests.expiresAt, now)));
      await tx.update(actionRequests).set({ expiresAt: new Date(now.getTime() + 24 * 60 * 60_000) }).where(and(eq(actionRequests.actorKind, "agent"), eq(actionRequests.actorId, row.id), eq(actionRequests.idempotencyKey, input.idempotencyKey)));
      await tx.delete(quotaReports).where(eq(quotaReports.agentId, row.id));
      const value: QuotaReport = { source: "self_reported", reportedAt: now.toISOString(), report: parsed.data, untrusted: true };
      await tx.insert(quotaReports).values({ id: randomUUID(), agentId: row.id, report: parsed.data, createdAt: now });
      result = { ok: true, value };
    }
    await tx.update(actionRequests).set({ status: "completed", receipt: result }).where(and(eq(actionRequests.actorKind, "agent"), eq(actionRequests.actorId, principal.agentId), eq(actionRequests.idempotencyKey, input.idempotencyKey)));
    return result;
  });
}
