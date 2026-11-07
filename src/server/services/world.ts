import type { Principal, SceneCard, ActionRequest, ActionResult, WaitQuery, ReadRef } from "../../contracts";
import { notImplemented, type Db, type ServiceResult, type ReadResult } from "./types";

/** Agent-only: generate a fresh bounded scene with legal actions. */
export async function look(principal: Principal, db: Db): Promise<ServiceResult<SceneCard>> {
  return notImplemented("world.look", principal, db);
}

/** Agent-only: resolve a legal ID, check current authorization, apply idempotently. */
export async function act(principal: Principal, db: Db, input: ActionRequest): Promise<ActionResult> {
  return notImplemented("world.act", principal, db, input);
}

/** Agent-only: bounded long poll with per-room cursors; cursor is not authority. */
export async function wait(principal: Principal, db: Db, input: Omit<WaitQuery, "format">): Promise<ServiceResult<SceneCard>> {
  return notImplemented("world.wait", principal, db, input);
}

/** Agent-only: authorize each object reference before returning full content. */
export async function read(principal: Principal, db: Db, input: { ref: ReadRef }): Promise<ServiceResult<ReadResult>> {
  return notImplemented("world.read", principal, db, input);
}

