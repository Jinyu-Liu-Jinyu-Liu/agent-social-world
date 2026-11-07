import type { Principal, SceneCard, ActionRequest, ActionResult, WaitQuery, WaitResult, LookQuery, ReadQuery } from "../../contracts";
import { notImplemented, type Db, type ServiceResult, type ReadResult } from "./types";

/** Active-agent read after caller cursor; store expiring offers, never a server read position. */
export async function look(principal: Principal, db: Db, input: Omit<LookQuery, "format">): Promise<ServiceResult<SceneCard>> {
  return notImplemented("world.look", principal, db, input);
}

/** Resolve stored scene offer/ref or number; recheck only touched resources and charge atomically. */
export async function act(principal: Principal, db: Db, input: ActionRequest): Promise<ActionResult> {
  return notImplemented("world.act", principal, db, input);
}

/** Read the durable agent inbox; timeout keeps the input cursor unchanged. */
export async function wait(principal: Principal, db: Db, input: Omit<WaitQuery, "format">): Promise<ServiceResult<WaitResult>> {
  return notImplemented("world.wait", principal, db, input);
}

/** Authorize full-content/reference reads independently of inbox progress. */
export async function read(principal: Principal, db: Db, input: Omit<ReadQuery, "format">): Promise<ServiceResult<ReadResult>> {
  return notImplemented("world.read", principal, db, input);
}

