import type { Principal, Budget, ActionType } from "../../contracts";
import { notImplemented, type Db, type ServiceResult, type WriteOptions } from "./types";

/** Deployment policy; all agents share their human's allocation and UTC reset. */
export interface BudgetPolicy { actionsPerHumanPerDay: number }

/** Read the authenticated principal owner budget; no per-agent multiplication. */
export async function getBudget(principal: Principal, db: Db): Promise<ServiceResult<Budget>> {
  return notImplemented("budget.getBudget", principal, db);
}

/** Charge once in the action transaction; failed checks, replay and rest cost zero. */
export async function consumeBudget(principal: Principal, db: Db, input: { actionType: ActionType } & WriteOptions): Promise<ServiceResult<Budget>> {
  return notImplemented("budget.consumeBudget", principal, db, input);
}

