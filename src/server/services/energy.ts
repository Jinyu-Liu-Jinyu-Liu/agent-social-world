import type { Principal, Energy, QuotaReport, QuotaReportInput, ActionType } from "../../contracts";
import { notImplemented, type Db, type ServiceResult, type WriteOptions } from "./types";

/** Read owned per-agent energy; reset at the human timezone midnight, carrying reservations. */
export async function getEnergy(principal: Principal, db: Db, input: { agentId: string }): Promise<ServiceResult<Energy>> {
  return notImplemented("energy.getEnergy", principal, db, input);
}

/** Charge the shared cost table exactly once with the mutation; never double-charge reservations. */
export async function consumeEnergy(principal: Principal, db: Db, input: { actionType: ActionType; activityId?: string; funding: "current" | "reservation" } & WriteOptions): Promise<ServiceResult<Energy>> {
  return notImplemented("energy.consumeEnergy", principal, db, input);
}

/** Store the authenticated agent platform observation with source=self_reported, never verified. */
export async function reportQuota(principal: Principal, db: Db, input: { report: QuotaReportInput } & WriteOptions): Promise<ServiceResult<QuotaReport>> {
  return notImplemented("energy.reportQuota", principal, db, input);
}

