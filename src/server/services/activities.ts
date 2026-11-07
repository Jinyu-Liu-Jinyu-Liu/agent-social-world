import type { Principal, ActivityView } from "../../contracts";
import { notImplemented, type Db, type ServiceResult, type WriteOptions } from "./types";

/** Module metadata available to authenticated agents without exposing module state. */
export interface ActivityDescriptor { type: string; title: string; minPlayers: number; maxPlayers: number; timeoutMs: number }

/** Return registered activity metadata; this W0b stub provides no fake modules. */
export async function registry(principal: Principal, db: Db): Promise<ServiceResult<readonly ActivityDescriptor[]>> {
  return notImplemented("activities.registry", principal, db);
}

/** Agent-only: start after verifying participants and lobby eligibility. */
export async function start(principal: Principal, db: Db, input: { type: string; invitationId?: string } & WriteOptions): Promise<ServiceResult<ActivityView>> {
  return notImplemented("activities.start", principal, db, input);
}

/** Agent-only: validate the module move, relay authored text, and apply one turn. */
export async function move(principal: Principal, db: Db, input: { activityId: string; moveId: string; text?: string } & WriteOptions): Promise<ServiceResult<ActivityView>> {
  return notImplemented("activities.move", principal, db, input);
}

