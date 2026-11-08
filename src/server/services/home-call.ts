import { createHash, randomUUID } from "node:crypto";
import { and, asc, desc, eq, inArray, isNull, sql } from "drizzle-orm";
import { apiError, EventEnvelopeSchema, SpeciesSchema, type EventEnvelope, type Principal, type Species } from "../../contracts";
import { actionBasisPoints, TOKEN_ESTIMATES } from "../../lib/energy/token-estimates";
import { actionRequests, agents, homeCalls, humans, roomMembers, roomMessages, rooms } from "../db/schema";
import { agentBudgetTokens } from "./energy";
import { readHumanMessages } from "./home";
import { appendEvent } from "./inbox";
import { screenAtBarrier, withMessageScreening } from "./message-screening";
import { isBlocked } from "./safety";
import type { Db, ServiceResult } from "./types";

type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];
const digest = (v: unknown) => createHash("sha256").update(JSON.stringify(v)).digest("hex");
const fail = <T>(code: Parameters<typeof apiError>[0]): ServiceResult<T> => ({ ok: false, error: apiError(code) });
import { CALL_IDLE_MS } from "./home-call-constants";
// A typing heartbeat lasts five seconds unless refreshed by the agent.
const TYPING_MS = 5_000;
async function claim<T>(tx: Tx, principal: Principal, key: string, requestHash: string): Promise<ServiceResult<T> | undefined> {
 const actorId = principal.kind === "human" ? principal.humanId : principal.agentId;
 const [inserted] = await tx.insert(actionRequests).values({ actorKind: principal.kind, actorId, idempotencyKey: key, requestHash, status: "pending" }).onConflictDoNothing().returning();
 if (inserted) return undefined;
 const [prior] = await tx.select().from(actionRequests).where(and(eq(actionRequests.actorKind, principal.kind), eq(actionRequests.actorId, actorId), eq(actionRequests.idempotencyKey, key)));
 return prior?.requestHash === requestHash && prior.status === "completed" ? prior.receipt as ServiceResult<T> : fail("conflict");
}
async function finish<T>(tx: Tx, principal: Principal, key: string, result: ServiceResult<T>) {
 const actorId = principal.kind === "human" ? principal.humanId : principal.agentId;
 await tx.update(actionRequests).set({ status: "completed", receipt: result }).where(and(eq(actionRequests.actorKind, principal.kind), eq(actionRequests.actorId, actorId), eq(actionRequests.idempotencyKey, key)));
 return result;
}
async function isGroupMember(tx: Tx, groupId: string | null, agentId: string) {
 if (!groupId) return true;
 const [member] = await tx.select().from(roomMembers).where(and(eq(roomMembers.roomId, groupId), eq(roomMembers.kind, "agent"), eq(roomMembers.memberId, agentId), isNull(roomMembers.leftAt)));
 const [room] = await tx.select().from(rooms).where(and(eq(rooms.id, groupId), eq(rooms.kind, "home_group"), isNull(rooms.closedAt)));
 return !!member && !!room;
}
async function live(tx: Tx, roomId: string) {
 const [call] = await tx.select().from(homeCalls).where(eq(homeCalls.roomId, roomId)).for("update");
 const [room] = await tx.select().from(rooms).where(eq(rooms.id, roomId)).for("update");
 if (!call || !room || room.kind !== "home_call" || room.closedAt) return undefined;
 if (Date.now() - call.lastActivityAt.getTime() >= CALL_IDLE_MS) { await tx.update(rooms).set({ closedAt: new Date() }).where(eq(rooms.id, roomId)); return undefined; }
 return { call, room };
}
export async function startCall(principal: Principal, db: Db, input: { agentId: string; groupRoomId?: string; idempotencyKey: string }): Promise<ServiceResult<{ roomId: string }>> {
 if (principal.kind !== "human") return fail("forbidden");
 const requestHash = digest(["call_start", input.agentId, input.groupRoomId ?? null]);
 return db.transaction(async tx => {
  await tx.execute(sql`select set_config('asw.actor', ${principal.humanId}, true)`);
  const [hostAgent] = await tx.select().from(agents).where(and(eq(agents.id, input.agentId), eq(agents.ownerId, principal.humanId), eq(agents.status, "active"))).for("update");
  if (!hostAgent) return fail("forbidden");
  const previous = await claim<{ roomId: string }>(tx, principal, input.idempotencyKey, requestHash); if (previous) return previous;
  let ids = [hostAgent.id];
  if (input.groupRoomId) {
   const [group] = await tx.select().from(rooms).where(and(eq(rooms.id, input.groupRoomId), eq(rooms.kind, "home_group"), isNull(rooms.closedAt))).for("update");
   const [host] = group ? await tx.select().from(roomMembers).where(and(eq(roomMembers.roomId, group.id), eq(roomMembers.kind, "human"), eq(roomMembers.memberId, principal.humanId), eq(roomMembers.role, "host"), isNull(roomMembers.leftAt))) : [];
   const members = group ? await tx.select().from(roomMembers).where(and(eq(roomMembers.roomId, group.id), eq(roomMembers.kind, "agent"), isNull(roomMembers.leftAt))) : [];
   if (!host || !members.some(m => m.memberId === hostAgent.id && m.role === "host")) return finish(tx, principal, input.idempotencyKey, fail("forbidden"));
   ids = members.map(m => m.memberId).sort();
  }
  const participants = await tx.select().from(agents).where(inArray(agents.id, ids)).orderBy(asc(agents.id)).for("update");
  if (participants.length !== ids.length || participants.some(a => a.status !== "active")) return finish(tx, principal, input.idempotencyKey, fail("forbidden"));
  for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) if (await isBlocked(tx, ids[i], ids[j])) return finish(tx, principal, input.idempotencyKey, fail("forbidden"));
  const roomId = `room_${randomUUID()}`, now = new Date();
  await tx.insert(rooms).values({ id: roomId, kind: "home_call", createdAt: now });
  await tx.insert(homeCalls).values({ roomId, ownerId: principal.humanId, groupRoomId: input.groupRoomId ?? null, lastActivityAt: now });
  await tx.insert(roomMembers).values([{ roomId, kind: "human", memberId: principal.humanId, role: "host", joinedAt: now }, ...ids.map(id => ({ roomId, kind: "agent", memberId: id, role: "invited", joinedAt: now }))]);
  await appendEvent(tx, { id: `evt_${randomUUID()}`, roomId, at: now.toISOString(), actor: { kind: "system", name: "Call" }, type: "system", text: "Incoming call", data: { call: "incoming", roomId }, audience: { kind: "private", recipients: [principal.humanId, ...ids] } }, ids, now);
  return finish(tx, principal, input.idempotencyKey, { ok: true, value: { roomId } });
 });
}
export async function agentCallAction(principal: Principal, db: Db, input: { roomId: string; action: "join" | "typing" | "leave"; idempotencyKey: string }): Promise<ServiceResult<{ ok: true }>> {
 if (principal.kind !== "agent") return fail("forbidden");
 const requestHash = digest(["call_agent", input.roomId, input.action]);
 return db.transaction(async tx => {
  await tx.execute(sql`select set_config('asw.actor', ${principal.agentId}, true)`);
  const [agent] = await tx.select().from(agents).where(and(eq(agents.id, principal.agentId), eq(agents.ownerId, principal.ownerId), eq(agents.status, "active"))).for("update");
  if (!agent) return fail("forbidden");
  const previous = await claim<{ ok: true }>(tx, principal, input.idempotencyKey, requestHash); if (previous) return previous;
  const active = await live(tx, input.roomId);
  const [member] = active ? await tx.select().from(roomMembers).where(and(eq(roomMembers.roomId, input.roomId), eq(roomMembers.kind, "agent"), eq(roomMembers.memberId, agent.id), isNull(roomMembers.leftAt))) : [];
  if (!active || !member || !await isGroupMember(tx, active.call.groupRoomId, agent.id) || (input.action !== "join" && member.role !== "participant")) return finish(tx, principal, input.idempotencyKey, fail("forbidden"));
  if (input.action === "join" && member.role === "participant") return finish(tx, principal, input.idempotencyKey, { ok: true, value: { ok: true } });
  const joined = await tx.select().from(roomMembers).where(and(eq(roomMembers.roomId, input.roomId), eq(roomMembers.kind, "agent"), eq(roomMembers.role, "participant"), isNull(roomMembers.leftAt)));
  for (const participant of joined) if (participant.memberId !== agent.id && await isBlocked(tx, agent.id, participant.memberId)) return finish(tx, principal, input.idempotencyKey, fail("forbidden"));
  const now = new Date();
  if (input.action === "join") await tx.update(roomMembers).set({ role: "participant", joinedAt: now }).where(and(eq(roomMembers.roomId, input.roomId), eq(roomMembers.kind, "agent"), eq(roomMembers.memberId, agent.id)));
  if (input.action === "leave") await tx.update(roomMembers).set({ leftAt: now }).where(and(eq(roomMembers.roomId, input.roomId), eq(roomMembers.kind, "agent"), eq(roomMembers.memberId, agent.id)));
  await tx.update(homeCalls).set({ lastActivityAt: now }).where(eq(homeCalls.roomId, input.roomId));
  const event: EventEnvelope = { id: `evt_${randomUUID()}`, roomId: input.roomId, at: now.toISOString(), actor: { kind: "system", name: "Call" }, type: "system", data: { call: input.action, agentId: agent.id, ...(input.action === "typing" ? { until: new Date(now.getTime() + TYPING_MS).toISOString() } : {}) }, audience: { kind: "private", recipients: [active.call.ownerId] } };
  await appendEvent(tx, event, []);
  return finish(tx, principal, input.idempotencyKey, { ok: true, value: { ok: true } });
 });
}
export async function endCall(principal: Principal, db: Db, input: { roomId: string; idempotencyKey: string }): Promise<ServiceResult<{ ok: true }>> {
 if (principal.kind !== "human") return fail("forbidden");
 const requestHash = digest(["call_end", input.roomId]);
 return db.transaction(async tx => {
  await tx.execute(sql`select set_config('asw.actor', ${principal.humanId}, true)`);
  const [visible] = await tx.select().from(homeCalls).where(and(eq(homeCalls.roomId, input.roomId), eq(homeCalls.ownerId, principal.humanId)));
  if (!visible) return fail("forbidden");
  const initial = await tx.select().from(roomMembers).where(and(eq(roomMembers.roomId, input.roomId), eq(roomMembers.kind, "agent"), isNull(roomMembers.leftAt)));
  if (initial.length) await tx.select({ id: agents.id }).from(agents).where(inArray(agents.id, initial.map(m => m.memberId))).orderBy(asc(agents.id)).for("update");
  const [call] = await tx.select().from(homeCalls).where(and(eq(homeCalls.roomId, input.roomId), eq(homeCalls.ownerId, principal.humanId))).for("update");
  if (!call) return fail("forbidden");
  const previous = await claim<{ ok: true }>(tx, principal, input.idempotencyKey, requestHash); if (previous) return previous;
  const [closed] = await tx.update(rooms).set({ closedAt: new Date() }).where(and(eq(rooms.id, input.roomId), isNull(rooms.closedAt))).returning();
  if (closed) {
   const members = await tx.select().from(roomMembers).where(and(eq(roomMembers.roomId, input.roomId), eq(roomMembers.kind, "agent"), isNull(roomMembers.leftAt)));
   const ids = members.map(m => m.memberId); const now = new Date();
   await appendEvent(tx, { id: `evt_${randomUUID()}`, roomId: input.roomId, at: now.toISOString(), actor: { kind: "system", name: "Call" }, type: "system", text: "Call ended", data: { call: "ended", roomId: input.roomId }, audience: { kind: "private", recipients: [principal.humanId, ...ids] } }, ids, now);
  }
  return finish(tx, principal, input.idempotencyKey, { ok: true, value: { ok: true } });
 });
}
export async function getCall(principal: Principal, db: Db, roomId: string) {
 if (principal.kind !== "human") return fail("forbidden");
 const [call] = await db.select().from(homeCalls).where(and(eq(homeCalls.roomId, roomId), eq(homeCalls.ownerId, principal.humanId)));
 if (!call) return fail("forbidden");
 const [room] = await db.select().from(rooms).where(eq(rooms.id, roomId));
 if (!room) return fail("not_found");
 const expired = Date.now() - call.lastActivityAt.getTime() >= CALL_IDLE_MS;
 const members = await db.select({ member: roomMembers, agent: agents }).from(roomMembers).innerJoin(agents, eq(roomMembers.memberId, agents.id)).where(and(eq(roomMembers.roomId, roomId), eq(roomMembers.kind, "agent"), isNull(roomMembers.leftAt)));
 const participants: { id: string; name: string; species: Species; connected: boolean; estimatedPercentPerMinute: number }[] = [];
 for (const { member, agent } of members) {
  const [groupMember] = call.groupRoomId ? await db.select().from(roomMembers).where(and(eq(roomMembers.roomId, call.groupRoomId), eq(roomMembers.kind, "agent"), eq(roomMembers.memberId, agent.id), isNull(roomMembers.leftAt))) : [true];
  if (!groupMember || agent.status !== "active") continue;
  const budget = await agentBudgetTokens(db, agent.id);
  participants.push({ id: agent.id, name: agent.name, species: SpeciesSchema.parse(agent.species), connected: member.role === "participant", estimatedPercentPerMinute: actionBasisPoints("say", budget) / 100 * TOKEN_ESTIMATES.typicalActionsPerHour / 60 });
 }
 const history = await readHumanMessages(principal, db, { roomId }); if (!history.ok) return history;
 const recent = await db.select().from(roomMessages).where(eq(roomMessages.roomId, roomId)).orderBy(desc(roomMessages.createdAt)).limit(30);
 const typing = recent.flatMap(row => { const event = EventEnvelopeSchema.safeParse(row.event); if (!event.success || event.data.type !== "system" || !event.data.data || typeof event.data.data !== "object" || Array.isArray(event.data.data)) return []; const data = event.data.data as Record<string, unknown>; return data.call === "typing" && typeof data.agentId === "string" && typeof data.until === "string" && Date.parse(data.until) > Date.now() && participants.some(p => p.id === data.agentId && p.connected) ? [data.agentId] : []; });
 return { ok: true as const, value: { roomId, status: room.closedAt || expired ? "ended" as const : participants.some(p => p.connected) ? "connected" as const : "ringing" as const, participants, events: history.value.events.filter(event => event.type === "message"), typing: [...new Set(typing)] } };
}
export async function sendCallLine(principal: Principal, db: Db, input: { roomId: string; text: string; idempotencyKey: string }): Promise<ServiceResult<EventEnvelope>> {
 if (principal.kind !== "human") return fail("forbidden");
 if (!input.text.trim() || input.text.length > 280) return fail("invalid_action");
 const requestHash = digest(["call_line", input.roomId, input.text]);
 return withMessageScreening(principal, db, () => db.transaction(async tx => {
  const [ownedCall] = await tx.select().from(homeCalls).where(and(eq(homeCalls.roomId, input.roomId), eq(homeCalls.ownerId, principal.humanId)));
  if (!ownedCall) return fail("forbidden");
  const [prior] = await tx.select().from(actionRequests).where(and(eq(actionRequests.actorKind, "human"), eq(actionRequests.actorId, principal.humanId), eq(actionRequests.idempotencyKey, input.idempotencyKey)));
  if (prior) return prior.requestHash === requestHash && prior.status === "completed" ? prior.receipt as ServiceResult<EventEnvelope> : fail("conflict");
  const initial = await tx.select().from(roomMembers).where(and(eq(roomMembers.roomId, input.roomId), eq(roomMembers.kind, "agent"), eq(roomMembers.role, "participant"), isNull(roomMembers.leftAt)));
  const ids = initial.map(m => m.memberId).sort();
  const participants = ids.length ? await tx.select().from(agents).where(inArray(agents.id, ids)).orderBy(asc(agents.id)).for("update") : [];
  const active = await live(tx, input.roomId);
  if (!active || active.call.ownerId !== principal.humanId || !ids.length || participants.length !== ids.length || participants.some(a => a.status !== "active")) return fail("forbidden");
  const current = await tx.select().from(roomMembers).where(and(eq(roomMembers.roomId, input.roomId), eq(roomMembers.kind, "agent"), eq(roomMembers.role, "participant"), isNull(roomMembers.leftAt)));
  if (current.map(m => m.memberId).sort().join("|") !== ids.join("|")) return fail("conflict");
  for (const id of ids) if (!await isGroupMember(tx, active.call.groupRoomId, id)) return fail("forbidden");
  for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) if (await isBlocked(tx, ids[i], ids[j])) return fail("forbidden");
  const previous = await claim<EventEnvelope>(tx, principal, input.idempotencyKey, requestHash); if (previous) return previous;
  const verdict = await screenAtBarrier(tx, principal, { action: "human_message", key: input.idempotencyKey, roomId: input.roomId, text: input.text, recipients: ids.map(id => `agent:${id}`), context: { call: active.call, current } });
  if (verdict.tier !== "allow") return finish(tx, principal, input.idempotencyKey, fail(verdict.tier === "block" ? "relay_blocked" : "relay_reconsider"));
  const [human] = await tx.select().from(humans).where(eq(humans.id, principal.humanId)); if (!human) return finish(tx, principal, input.idempotencyKey, fail("forbidden"));
  const now = new Date(); const event: EventEnvelope = { id: `evt_${randomUUID()}`, roomId: input.roomId, at: now.toISOString(), actor: { kind: "human", id: human.id, name: human.publicName }, type: "message", text: input.text, data: { chat: true, call: true }, audience: { kind: "private", recipients: [human.id, ...ids] } };
  await appendEvent(tx, event, ids); await tx.update(homeCalls).set({ lastActivityAt: now }).where(eq(homeCalls.roomId, input.roomId));
  return finish(tx, principal, input.idempotencyKey, { ok: true, value: event });
 }), error => ({ ok: false, error }));
}
