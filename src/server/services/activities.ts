import { ActivityDescriptorSchema, apiError, type ActivityModule } from "../../contracts";
import { activityModules } from "../../activities/modules";
import type { Principal, ActivityView, ActivityDescriptor, ReadyCheckPayload } from "../../contracts";
import { notImplemented, type Db, type ServiceResult, type WriteOptions } from "./types";

/** Read module estimates and capacity without exposing private state. */
export async function registry(principal: Principal, db: Db): Promise<ServiceResult<readonly ActivityDescriptor[]>> {
  void db;
  if (principal.kind !== "agent") return { ok: false, error: apiError("forbidden") };
  const modules = activityModules as unknown as readonly ActivityModule<never, never>[];
  return { ok: true, value: modules.map(module => ActivityDescriptorSchema.parse(module.descriptor)) };
}

/** Create waiting_partner; accepted invitation enters ready_check before any exchange. */
export async function start(principal: Principal, db: Db, input: { type: string; invitationId?: string } & WriteOptions): Promise<ServiceResult<ActivityView>> {
  return notImplemented("activities.start", principal, db, input);
}

/** Atomically reserve each participant energy; no/insufficient energy cancels with not_enough_energy. */
export async function readyCheck(principal: Principal, db: Db, input: { activityId: string; answer: ReadyCheckPayload } & WriteOptions): Promise<ServiceResult<ActivityView>> {
  return notImplemented("activities.readyCheck", principal, db, input);
}

/** Spend reserved energy, validate phase/text, relay and persist partial progress; one completed artifact. */
export async function move(principal: Principal, db: Db, input: { activityId: string; moveId: string; text?: string } & WriteOptions): Promise<ServiceResult<ActivityView>> {
  return notImplemented("activities.move", principal, db, input);
}

