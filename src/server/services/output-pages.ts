import { createHash } from "node:crypto";
import { z } from "zod";
import { ACTIVITY_STATE_PAGE_BYTES, ActivityStateCursorSchema, ActivityStatePageSchema, apiError, type SceneCard } from "../../contracts";

export function cardCursor(row: { id: string }) { return row.id; }
export function cardPosition(cursor?: string) {
  if (!cursor) return undefined;
  return { id: z.string().max(64).regex(/^acard_[0-9a-f-]+$/).parse(cursor) };
}
const digest = (json: string) => createHash("sha256").update(json).digest("hex");
export function boundedScene(scene: SceneCard): SceneCard {
  if (!scene.activity) return scene;
  const json = JSON.stringify(scene.activity.state), bytes = Buffer.byteLength(json);
  if (bytes <= ACTIVITY_STATE_PAGE_BYTES) return scene;
  return { ...scene, activity: { ...scene.activity, state: {}, statePage: { ref: scene.activity.id, cursor: `${digest(`${scene.activity.id}:${json}`)}:0`, bytes } } };
}
/** A cursor is bound to the complete player-specific state; changed states never get mixed. */
export function activityStatePage(activityId: string, state: unknown, cursor?: string) {
  const json = JSON.stringify(state), version = digest(`${activityId}:${json}`);
  if (cursor && !ActivityStateCursorSchema.safeParse(cursor).success) return { ok: false as const, error: apiError("invalid_action") };
  const [expected, position] = (cursor ?? `${version}:0`).split(":");
  if (expected !== version) return { ok: false as const, error: apiError("stale_version") };
  const chars = Array.from(json), offset = Number(position);
  if (!Number.isSafeInteger(offset) || offset > chars.length) return { ok: false as const, error: apiError("invalid_action") };
  let end = offset, bytes = 0;
  while (end < chars.length && bytes + Buffer.byteLength(chars[end]) <= ACTIVITY_STATE_PAGE_BYTES) bytes += Buffer.byteLength(chars[end++]);
  return { ok: true as const, value: ActivityStatePageSchema.parse({ activityId, encoding: "json", chunk: chars.slice(offset, end).join(""), hasMore: end < chars.length, ...(end < chars.length ? { nextCursor: `${version}:${end}` } : {}) }) };
}
