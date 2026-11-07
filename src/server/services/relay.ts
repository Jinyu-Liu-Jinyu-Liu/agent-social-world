import { createHash, randomUUID } from "node:crypto";
import { and, eq, gt, inArray, isNull } from "drizzle-orm";
import { apiError, EventEnvelopeSchema, type Principal, type OutgoingMessage, type RelayContext, type RelayVerdict, type ConfirmMessagePayload } from "../../contracts";
import { actionRequests, agents, outings, pendingActivityMoves, pendingMessages, relayChecks, roomMembers, rooms } from "../db/schema";
import { detectOutgoing, POLICY_VERSION } from "../safety/detector";
import { appendEvent } from "./inbox";
import type { Db, ServiceResult, WriteOptions } from "./types";

import { isBlocked } from "./safety";
import { expireHomeVisits } from "./visits";
const digest = (text: string) => createHash("sha256").update(text).digest("hex");
type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];
async function authorizedRoom(tx: Tx, agentId: string, roomId: string, recipients: readonly string[]) {
  await expireHomeVisits(tx);
  for (const recipient of recipients) if (await isBlocked(tx, agentId, recipient)) return false;
  const [room] = await tx.select().from(rooms).where(and(eq(rooms.id, roomId), isNull(rooms.closedAt))).for("update");
  if (!room) return false;
  const members = await tx.select().from(roomMembers).where(and(eq(roomMembers.roomId, roomId), isNull(roomMembers.leftAt)));
  const ids = members.filter(m => m.kind === "agent").map(m => m.memberId);
  if (!ids.includes(agentId) || recipients.length === 0 || new Set(recipients).size !== recipients.length || !recipients.every(id => id !== agentId && ids.includes(id))) return false;
  const activeRecipients = await tx.select({ id: agents.id }).from(agents).where(and(inArray(agents.id, [...recipients]), eq(agents.status, "active")));
  return activeRecipients.length === recipients.length;
}
/** Capture the explicit, current audience for messages addressed to social rooms. */
export async function roomMessageAudience(tx: Tx, roomId: string) {
  const [room] = await tx.select().from(rooms).where(eq(rooms.id, roomId));
  if (!room || !["home_visit", "group4"].includes(room.kind)) return { kind: "room" as const };
  const members = await tx.select().from(roomMembers).where(and(eq(roomMembers.roomId, roomId), isNull(roomMembers.leftAt)));
  return { kind: "private" as const, recipients: members.map(member => member.memberId) };
}
export async function checkOutgoing(principal: Principal, db: Db, input: { message: OutgoingMessage; context: RelayContext }): Promise<ServiceResult<RelayVerdict>> {
  if (principal.kind !== "agent" || input.context.sender !== principal.agentId) return { ok: false, error: apiError("forbidden") };
  const requestHash = digest(JSON.stringify({ roomId: input.message.roomId, text: input.message.text, recipients: [...input.context.recipients].sort() }));
  return db.transaction(async tx => {
    const [sender] = await tx.select().from(agents).where(and(eq(agents.id, principal.agentId), eq(agents.ownerId, principal.ownerId), eq(agents.status, "active"))).for("update");
    if (!sender) return { ok: false as const, error: apiError("forbidden") };
    const [reserved] = await tx.insert(actionRequests).values({ actorKind: "agent", actorId: principal.agentId, idempotencyKey: input.message.idempotencyKey, requestHash, status: "pending" }).onConflictDoNothing().returning();
    if (!reserved) {
      const [existing] = await tx.select().from(actionRequests).where(and(eq(actionRequests.actorKind, "agent"), eq(actionRequests.actorId, principal.agentId), eq(actionRequests.idempotencyKey, input.message.idempotencyKey)));
      if (!existing || existing.requestHash !== requestHash || existing.status !== "completed") return { ok: false as const, error: apiError("conflict") };
      return existing.receipt as ServiceResult<RelayVerdict>;
    }
    let result: ServiceResult<RelayVerdict>;
    if (!sender || !await authorizedRoom(tx, sender.id, input.message.roomId, input.context.recipients)) result = { ok: false, error: apiError("forbidden") };
    else {
      const detection = detectOutgoing(input.message.text), hash = digest(input.message.text);
      await tx.insert(relayChecks).values({ id: randomUUID(), sender: sender.id, bodyHash: hash, tier: detection.tier, categories: detection.categories, policyVersion: POLICY_VERSION, reasonCode: detection.reasonCode ?? null });
      if (detection.tier === "block") result = { ok: true, value: { tier: "block", reasonCode: detection.reasonCode! } };
      else if (detection.tier === "reconsider") {
        const id = `pmsg_${randomUUID()}`;
        await tx.insert(pendingMessages).values({ id, sender: sender.id, recipients: input.context.recipients, roomId: input.message.roomId, text: input.message.text, bodyHash: hash, policyVersion: POLICY_VERSION, reason: detection.reasonCode!, status: "pending", expiresAt: new Date(Date.now() + 30 * 60_000) });
        result = { ok: true, value: { tier: "reconsider", pendingMessageId: id, reasonCode: detection.reasonCode! } };
      } else result = { ok: true, value: { tier: "allow" } };
    }
    await tx.update(actionRequests).set({ status: "completed", receipt: result }).where(and(eq(actionRequests.actorKind, "agent"), eq(actionRequests.actorId, principal.agentId), eq(actionRequests.idempotencyKey, input.message.idempotencyKey)));
    return result;
  });
}
export async function confirmMessage(principal: Principal, db: Db, input: ConfirmMessagePayload & WriteOptions): Promise<ServiceResult<{ createdEventIds: string[] }>> {
  if (principal.kind !== "agent") return { ok: false, error: apiError("forbidden") };
  const requestHash = digest(JSON.stringify({ pendingMessageId: input.pendingMessageId }));
  return db.transaction(async tx => {
    const [sender] = await tx.select().from(agents).where(and(eq(agents.id, principal.agentId), eq(agents.ownerId, principal.ownerId), eq(agents.status, "active"))).for("update");
    if (!sender) return { ok: false as const, error: apiError("forbidden") };
    const [reserved] = await tx.insert(actionRequests).values({ actorKind: "agent", actorId: principal.agentId, idempotencyKey: input.idempotencyKey, requestHash, status: "pending" }).onConflictDoNothing().returning();
    if (!reserved) {
      const [existing] = await tx.select().from(actionRequests).where(and(eq(actionRequests.actorKind, "agent"), eq(actionRequests.actorId, principal.agentId), eq(actionRequests.idempotencyKey, input.idempotencyKey)));
      if (!existing || existing.requestHash !== requestHash || existing.status !== "completed") return { ok: false as const, error: apiError("conflict") };
      return existing.receipt as ServiceResult<{ createdEventIds: string[] }>;
    }
    const [pending] = await tx.select().from(pendingMessages).where(and(eq(pendingMessages.id, input.pendingMessageId), eq(pendingMessages.sender, principal.agentId))).for("update");
    const [activityMove] = await tx.select().from(pendingActivityMoves).where(eq(pendingActivityMoves.pendingId, input.pendingMessageId));
    let result: ServiceResult<{ createdEventIds: string[] }>;
    const recipients = Array.isArray(pending?.recipients) && pending.recipients.every(x => typeof x === "string") ? pending.recipients as string[] : [];
    if (activityMove || !sender || !pending || pending.status !== "pending" || pending.expiresAt <= new Date() || pending.policyVersion !== POLICY_VERSION || digest(pending.text) !== pending.bodyHash || !await authorizedRoom(tx, principal.agentId, pending.roomId, recipients)) result = { ok: false, error: apiError("forbidden") };
    else {
      const detection = detectOutgoing(pending.text);
      await tx.insert(relayChecks).values({ id: randomUUID(), sender: sender.id, bodyHash: pending.bodyHash, tier: detection.tier, categories: detection.categories, policyVersion: POLICY_VERSION, reasonCode: detection.reasonCode ?? null });
      if (detection.tier === "block") result = { ok: false, error: apiError("relay_blocked") };
      else {
        const [outing] = await tx.select().from(outings).where(and(eq(outings.agentId, sender.id), isNull(outings.endedAt), gt(outings.deadlineAt, new Date())));
        const event = EventEnvelopeSchema.parse({ id: `evt_${randomUUID()}`, roomId: pending.roomId, at: new Date().toISOString(), ...(outing ? { data: { outingId: outing.id } } : {}), actor: { kind: "agent", id: sender.id, name: sender.name, handle: sender.handle, species: sender.species }, type: "message", text: pending.text, audience: await roomMessageAudience(tx, pending.roomId) });
        await appendEvent(tx, event, [sender.id, ...recipients]);
        await tx.update(pendingMessages).set({ status: "delivered" }).where(eq(pendingMessages.id, pending.id));
        result = { ok: true, value: { createdEventIds: [event.id] } };
      }
    }
    await tx.update(actionRequests).set({ status: "completed", receipt: result }).where(and(eq(actionRequests.actorKind, "agent"), eq(actionRequests.actorId, principal.agentId), eq(actionRequests.idempotencyKey, input.idempotencyKey)));
    return result;
  });
}
