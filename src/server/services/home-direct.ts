import { createHash, randomUUID } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { apiError, type EventEnvelope, type Principal, type RoomMessagesPage } from "../../contracts";
import { actionRequests, agents, humans, roomMembers, rooms } from "../db/schema";
import { appendEvent } from "./inbox";
import { readHumanMessages } from "./home";
import { screenAtBarrier, screeningTimestamp, withMessageScreening } from "./message-screening";
import type { Db, ServiceResult } from "./types";

const digest = (value: unknown) => createHash("sha256").update(JSON.stringify(value)).digest("hex");
export const homeDirectId = (ownerId: string, agentId: string) => `room_h${digest([ownerId, agentId]).slice(0, 24)}`;
const fail = <T>(code: Parameters<typeof apiError>[0]): ServiceResult<T> => ({ ok: false, error: apiError(code) });

export async function readHomeDirect(principal: Principal, db: Db, agentId: string): Promise<ServiceResult<RoomMessagesPage>> {
 if (principal.kind !== "human") return fail("forbidden");
 const [agent] = await db.select().from(agents).where(and(eq(agents.id, agentId), eq(agents.ownerId, principal.humanId), eq(agents.status, "active")));
 if (!agent) return fail("forbidden");
 const id = homeDirectId(principal.humanId, agentId);
 const [room] = await db.select().from(rooms).where(eq(rooms.id, id));
 if (!room) return { ok: true, value: { roomId: id, events: [], nextCursor: null, hasMore: false } };
 if (room.kind !== "home_direct" || room.closedAt) return fail("forbidden");
 return readHumanMessages(principal, db, { roomId: id });
}

export async function sendHomeDirect(principal: Principal, db: Db, input: { agentId: string; text: string; idempotencyKey: string }): Promise<ServiceResult<EventEnvelope>> {
 if (principal.kind !== "human") return fail("forbidden");
 if (!input.text.trim() || input.text.length > 280) return fail("invalid_action");
 const requestHash = digest(["home_direct", input.agentId, input.text]);
 return withMessageScreening(principal, db, () => db.transaction(async tx => {
  const [agent] = await tx.select().from(agents).where(and(eq(agents.id, input.agentId), eq(agents.ownerId, principal.humanId), eq(agents.status, "active"))).for("update");
  if (!agent) return fail("forbidden");
  const [human] = await tx.select().from(humans).where(eq(humans.id, principal.humanId));
  if (!human) return fail("forbidden");
  const [existing] = await tx.select().from(actionRequests).where(and(eq(actionRequests.actorKind, "human"), eq(actionRequests.actorId, principal.humanId), eq(actionRequests.idempotencyKey, input.idempotencyKey)));
  if (existing) return existing.requestHash === requestHash && existing.status === "completed" ? existing.receipt as ServiceResult<EventEnvelope> : fail("conflict");
  const roomId = homeDirectId(principal.humanId, agent.id), now = screeningTimestamp();
  await tx.insert(rooms).values({ id: roomId, kind: "home_direct", createdAt: now }).onConflictDoNothing();
  const [room] = await tx.select().from(rooms).where(eq(rooms.id, roomId)).for("update");
  if (!room || room.kind !== "home_direct" || room.closedAt) return fail("forbidden");
  await tx.insert(roomMembers).values([{ roomId, kind: "human", memberId: principal.humanId, role: "host", joinedAt: now }, { roomId, kind: "agent", memberId: agent.id, role: "participant", joinedAt: now }]).onConflictDoNothing();
  const members = await tx.select().from(roomMembers).where(eq(roomMembers.roomId, roomId));
  if (members.length !== 2 || members.some(m => m.leftAt || !((m.kind === "human" && m.memberId === principal.humanId) || (m.kind === "agent" && m.memberId === agent.id)))) return fail("forbidden");
  const [claimed] = await tx.insert(actionRequests).values({ actorKind: "human", actorId: principal.humanId, idempotencyKey: input.idempotencyKey, requestHash, status: "pending" }).onConflictDoNothing().returning();
  if (!claimed) { const [prior] = await tx.select().from(actionRequests).where(and(eq(actionRequests.actorKind, "human"), eq(actionRequests.actorId, principal.humanId), eq(actionRequests.idempotencyKey, input.idempotencyKey))); return prior?.requestHash === requestHash && prior.status === "completed" ? prior.receipt as ServiceResult<EventEnvelope> : fail("conflict"); }
  const verdict = await screenAtBarrier(tx, principal, { action: "human_message", key: input.idempotencyKey, roomId, text: input.text, recipients: [`agent:${agent.id}`], context: { room, members } });
  let result: ServiceResult<EventEnvelope>;
  if (verdict.tier !== "allow") result = fail(verdict.tier === "block" ? "relay_blocked" : "relay_reconsider");
  else {
   const deliveredAt = new Date();
   const event: EventEnvelope = { id: `evt_${randomUUID()}`, roomId, at: deliveredAt.toISOString(), actor: { kind: "human", id: human.id, name: human.publicName }, type: "message", text: input.text, data: { chat: true }, audience: { kind: "private", recipients: [human.id, agent.id] } };
   await appendEvent(tx, event, [agent.id], deliveredAt); result = { ok: true, value: event };
  }
  await tx.update(actionRequests).set({ status: "completed", receipt: result }).where(and(eq(actionRequests.actorKind, "human"), eq(actionRequests.actorId, human.id), eq(actionRequests.idempotencyKey, input.idempotencyKey)));
  return result;
 }), error => ({ ok: false, error }));
}
