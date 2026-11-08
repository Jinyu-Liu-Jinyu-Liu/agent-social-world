import { createHash, randomUUID } from "node:crypto";
import { and, asc, eq, inArray, isNull, sql } from "drizzle-orm";
import { apiError, SpeciesSchema, type EventEnvelope, type Principal, type RoomMessagesPage, type Species } from "../../contracts";
import { actionRequests, agents, homeCalls, humans, invitations, roomMembers, rooms } from "../db/schema";
import { friendships } from "./friendship";
import { readHumanMessages } from "./home";
import { appendEvent } from "./inbox";
import { screenAtBarrier, withMessageScreening } from "./message-screening";
import { isBlocked } from "./safety";
import type { Db, ServiceResult } from "./types";
type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];
const hash = (value: unknown) => createHash("sha256").update(JSON.stringify(value)).digest("hex");
const groupId = (owner: string, agent: string) => `room_hg${hash([owner, agent]).slice(0, 24)}`;
const fail = <T>(code: Parameters<typeof apiError>[0]): ServiceResult<T> => ({ ok: false, error: apiError(code) });
type Mutation = { action: "create"; hostAgentId: string } | { action: "invite"; hostAgentId: string; guestAgentId: string } | { action: "accept" | "decline"; invitationId: string } | { action: "remove"; roomId: string; agentId: string };
async function inviteRoom(tx: Tx, host: typeof agents.$inferSelect, now: Date) {
 const id = groupId(host.ownerId, host.id);
 await tx.insert(rooms).values({ id, kind: "home_group", createdAt: now }).onConflictDoNothing();
 const [room] = await tx.select().from(rooms).where(eq(rooms.id, id)).for("update");
 if (!room || room.kind !== "home_group" || room.closedAt) return undefined;
 await tx.insert(roomMembers).values([{ roomId: id, kind: "human", memberId: host.ownerId, role: "host", joinedAt: now }, { roomId: id, kind: "agent", memberId: host.id, role: "host", joinedAt: now }]).onConflictDoNothing();
 return room;
}
async function approvedFriend(tx: Tx, host: typeof agents.$inferSelect, guest: typeof agents.$inferSelect) {
 return host.status === "active" && guest.status === "active" && host.ownerId !== guest.ownerId && !await isBlocked(tx, host.id, guest.id) && (await friendships(tx)).some(r => r.stars > 0 && r.agentIds.includes(host.id) && r.agentIds.includes(guest.id));
}
type GroupList = { groups: { id: string; hostAgentId: string; members: { id: string; name: string; species: Species }[] }[]; requests: { id: string; hostName: string; guestName: string }[]; joined: { roomId: string; agentId: string; agentName: string; hostName: string }[] };
export async function listHomeGroups(principal: Principal, db: Db): Promise<ServiceResult<GroupList>> {
 if (principal.kind !== "human") return fail("forbidden");
 const owned = await db.select().from(agents).where(and(eq(agents.ownerId, principal.humanId), eq(agents.status, "active")));
 const ids = owned.map(a => a.id);
 const pending = ids.length ? await db.select().from(invitations).where(and(eq(invitations.kind, "home_group"), eq(invitations.status, "pending"), inArray(invitations.toAgent, ids))) : [];
 const requests = [];
 for (const invitation of pending) {
  if (invitation.expiresAt <= new Date()) continue;
  const [host] = await db.select().from(agents).where(eq(agents.id, invitation.fromAgent));
  const guest = owned.find(a => a.id === invitation.toAgent);
  if (host && guest) requests.push({ id: invitation.id, hostName: host.name, guestName: guest.name });
 }
 const groups = [];
 for (const host of owned) {
  const id = groupId(principal.humanId, host.id);
  const [room] = await db.select().from(rooms).where(and(eq(rooms.id, id), eq(rooms.kind, "home_group"), isNull(rooms.closedAt)));
  if (!room) continue;
  const members = await db.select({ agent: agents }).from(roomMembers).innerJoin(agents, eq(roomMembers.memberId, agents.id)).where(and(eq(roomMembers.roomId, id), eq(roomMembers.kind, "agent"), isNull(roomMembers.leftAt)));
  groups.push({ id, hostAgentId: host.id, members: members.map(({ agent }) => ({ id: agent.id, name: agent.name, species: SpeciesSchema.parse(agent.species) })) });
 }
 const joined: { roomId: string; agentId: string; agentName: string; hostName: string }[] = [];
 for (const guest of owned) {
  const memberships = await db.select({ member: roomMembers, room: rooms }).from(roomMembers).innerJoin(rooms, eq(rooms.id, roomMembers.roomId)).where(and(eq(roomMembers.kind, "agent"), eq(roomMembers.memberId, guest.id), eq(roomMembers.role, "guest"), isNull(roomMembers.leftAt), eq(rooms.kind, "home_group"), isNull(rooms.closedAt)));
  for (const { room } of memberships) {
   const [hostMember] = await db.select().from(roomMembers).where(and(eq(roomMembers.roomId, room.id), eq(roomMembers.kind, "agent"), eq(roomMembers.role, "host"), isNull(roomMembers.leftAt)));
   const [host] = hostMember ? await db.select().from(agents).where(eq(agents.id, hostMember.memberId)) : [];
   if (host) joined.push({ roomId: room.id, agentId: guest.id, agentName: guest.name, hostName: host.name });
  }
 }
 return { ok: true as const, value: { groups, requests, joined } };
}
export async function mutateHomeGroup(principal: Principal, db: Db, mutation: Mutation, key: string): Promise<ServiceResult<{ ok: true }>> {
 if (principal.kind !== "human") return fail("forbidden");
 const requestHash = hash(["home_group", mutation]);
 return db.transaction(async tx => {
  await tx.execute(sql`select set_config('asw.actor', ${principal.humanId}, true)`);
  const [previous] = await tx.select().from(actionRequests).where(and(eq(actionRequests.actorKind, "human"), eq(actionRequests.actorId, principal.humanId), eq(actionRequests.idempotencyKey, key)));
  if (previous) return previous.requestHash === requestHash && previous.status === "completed" ? previous.receipt as ServiceResult<{ ok: true }> : fail("conflict");
  const [claimed] = await tx.insert(actionRequests).values({ actorKind: "human", actorId: principal.humanId, idempotencyKey: key, requestHash, status: "pending" }).onConflictDoNothing().returning();
  if (!claimed) { const [prior] = await tx.select().from(actionRequests).where(and(eq(actionRequests.actorKind, "human"), eq(actionRequests.actorId, principal.humanId), eq(actionRequests.idempotencyKey, key))); return prior?.requestHash === requestHash && prior.status === "completed" ? prior.receipt as ServiceResult<{ ok: true }> : fail("conflict"); }
  let result: ServiceResult<{ ok: true }> = fail("forbidden"); const now = new Date();
  if (mutation.action === "create") {
   const [host] = await tx.select().from(agents).where(and(eq(agents.id, mutation.hostAgentId), eq(agents.ownerId, principal.humanId), eq(agents.status, "active"))).for("update");
   if (host && await inviteRoom(tx, host, now)) result = { ok: true, value: { ok: true } };
  } else if (mutation.action === "invite") {
   const selected = await tx.select().from(agents).where(inArray(agents.id, [mutation.hostAgentId, mutation.guestAgentId])).orderBy(asc(agents.id)).for("update");
   const host = selected.find(a => a.id === mutation.hostAgentId), guest = selected.find(a => a.id === mutation.guestAgentId);
   if (host && guest && host.ownerId === principal.humanId && await approvedFriend(tx, host, guest)) {
    const room = await inviteRoom(tx, host, now);
    const [member] = room ? await tx.select().from(roomMembers).where(and(eq(roomMembers.roomId, room.id), eq(roomMembers.kind, "agent"), eq(roomMembers.memberId, guest.id))) : [];
    const [pending] = await tx.select().from(invitations).where(and(eq(invitations.fromAgent, host.id), eq(invitations.toAgent, guest.id), eq(invitations.kind, "home_group"), eq(invitations.status, "pending")));
    if (room && !member?.leftAt && member) result = fail("conflict");
    else if (pending && pending.expiresAt > now) result = fail("conflict");
    else if (room) {
     if (pending) await tx.update(invitations).set({ status: "expired" }).where(eq(invitations.id, pending.id));
     // The existing visit invitation lifetime is 30 minutes; group approvals use the same window.
     await tx.insert(invitations).values({ id: `inv_${randomUUID()}`, fromAgent: host.id, toAgent: guest.id, kind: "home_group", status: "pending", createdAt: now, expiresAt: new Date(now.getTime() + 30 * 60_000) });
     result = { ok: true, value: { ok: true } };
    }
   }
  } else if (mutation.action === "accept" || mutation.action === "decline") {
   const [invitation] = await tx.select().from(invitations).where(and(eq(invitations.id, mutation.invitationId), eq(invitations.kind, "home_group"))).for("update");
   if (invitation) {
    const selected = await tx.select().from(agents).where(inArray(agents.id, [invitation.fromAgent, invitation.toAgent])).orderBy(asc(agents.id)).for("update");
    const host = selected.find(a => a.id === invitation.fromAgent), guest = selected.find(a => a.id === invitation.toAgent);
    if (host && guest && guest.ownerId === principal.humanId && invitation.status === "pending" && invitation.expiresAt > now && await approvedFriend(tx, host, guest)) {
     const room = await inviteRoom(tx, host, now);
     if (room) {
      const members = await tx.select().from(roomMembers).where(and(eq(roomMembers.roomId, room.id), eq(roomMembers.kind, "agent"), isNull(roomMembers.leftAt)));
      // Agent chat contracts support at most 11 peers, including the human owner.
      if (mutation.action === "accept" && members.length >= 11) result = fail("conflict");
      else {
       await tx.update(invitations).set({ status: mutation.action === "accept" ? "accepted" : "declined" }).where(eq(invitations.id, invitation.id));
       if (mutation.action === "accept") await tx.insert(roomMembers).values({ roomId: room.id, kind: "agent", memberId: guest.id, role: "guest", joinedAt: now }).onConflictDoUpdate({ target: [roomMembers.roomId, roomMembers.kind, roomMembers.memberId], set: { joinedAt: now, leftAt: null } });
       result = { ok: true, value: { ok: true } };
      }
     }
    }
   }
  } else if (mutation.action === "remove") {
   const [target] = await tx.select().from(agents).where(eq(agents.id, mutation.agentId)).for("update");
   const [room] = await tx.select().from(rooms).where(and(eq(rooms.id, mutation.roomId), eq(rooms.kind, "home_group"), isNull(rooms.closedAt))).for("update");
   const [host] = room ? await tx.select().from(roomMembers).where(and(eq(roomMembers.roomId, room.id), eq(roomMembers.kind, "human"), eq(roomMembers.role, "host"), isNull(roomMembers.leftAt))) : [];
   const [member] = room && target ? await tx.select().from(roomMembers).where(and(eq(roomMembers.roomId, room.id), eq(roomMembers.kind, "agent"), eq(roomMembers.memberId, target.id), isNull(roomMembers.leftAt))) : [];
   if (room && host && target && member && member.role === "guest" && (host.memberId === principal.humanId || target.ownerId === principal.humanId)) {
    await tx.update(roomMembers).set({ leftAt: now }).where(and(eq(roomMembers.roomId, room.id), eq(roomMembers.kind, "agent"), eq(roomMembers.memberId, target.id)));
    const relatedCalls = await tx.select({ roomId: homeCalls.roomId }).from(homeCalls).where(eq(homeCalls.groupRoomId, room.id));
    if (relatedCalls.length) await tx.update(roomMembers).set({ leftAt: now }).where(and(inArray(roomMembers.roomId, relatedCalls.map(call => call.roomId)), eq(roomMembers.kind, "agent"), eq(roomMembers.memberId, target.id), isNull(roomMembers.leftAt)));
    result = { ok: true, value: { ok: true } };
   }
  }
  await tx.update(actionRequests).set({ status: "completed", receipt: result }).where(and(eq(actionRequests.actorKind, "human"), eq(actionRequests.actorId, principal.humanId), eq(actionRequests.idempotencyKey, key)));
  return result;
 });
}
export async function readHomeGroup(principal: Principal, db: Db, roomId: string): Promise<ServiceResult<RoomMessagesPage>> {
 if (principal.kind !== "human") return fail("forbidden");
 const [room] = await db.select().from(rooms).where(and(eq(rooms.id, roomId), eq(rooms.kind, "home_group"), isNull(rooms.closedAt)));
 const [host] = room ? await db.select().from(roomMembers).where(and(eq(roomMembers.roomId, roomId), eq(roomMembers.kind, "human"), eq(roomMembers.role, "host"), eq(roomMembers.memberId, principal.humanId), isNull(roomMembers.leftAt))) : [];
 return host ? readHumanMessages(principal, db, { roomId }) : fail("forbidden");
}
export async function sendHomeGroup(principal: Principal, db: Db, input: { roomId: string; text: string; idempotencyKey: string }): Promise<ServiceResult<EventEnvelope>> {
 if (principal.kind !== "human") return fail("forbidden");
 if (!input.text.trim() || input.text.length > 280) return fail("invalid_action");
 const requestHash = hash(["home_group_message", input.roomId, input.text]);
 return withMessageScreening(principal, db, () => db.transaction(async tx => {
  const existingMembers = await tx.select().from(roomMembers).where(and(eq(roomMembers.roomId, input.roomId), eq(roomMembers.kind, "agent"), isNull(roomMembers.leftAt)));
  const ids = existingMembers.map(m => m.memberId).sort();
  const participants = ids.length ? await tx.select().from(agents).where(inArray(agents.id, ids)).orderBy(asc(agents.id)).for("update") : [];
  const [room] = await tx.select().from(rooms).where(and(eq(rooms.id, input.roomId), eq(rooms.kind, "home_group"), isNull(rooms.closedAt))).for("update");
  const [host] = await tx.select().from(roomMembers).where(and(eq(roomMembers.roomId, input.roomId), eq(roomMembers.kind, "human"), eq(roomMembers.role, "host"), eq(roomMembers.memberId, principal.humanId), isNull(roomMembers.leftAt)));
  const members = await tx.select().from(roomMembers).where(and(eq(roomMembers.roomId, input.roomId), eq(roomMembers.kind, "agent"), isNull(roomMembers.leftAt)));
  if (!room || !host || participants.length !== ids.length || participants.some(a => a.status !== "active") || members.map(m => m.memberId).sort().join("|") !== ids.join("|")) return fail("forbidden");
  for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) if (await isBlocked(tx, ids[i], ids[j])) return fail("forbidden");
  const [claimed] = await tx.insert(actionRequests).values({ actorKind: "human", actorId: principal.humanId, idempotencyKey: input.idempotencyKey, requestHash, status: "pending" }).onConflictDoNothing().returning();
  if (!claimed) { const [prior] = await tx.select().from(actionRequests).where(and(eq(actionRequests.actorKind, "human"), eq(actionRequests.actorId, principal.humanId), eq(actionRequests.idempotencyKey, input.idempotencyKey))); return prior?.requestHash === requestHash && prior.status === "completed" ? prior.receipt as ServiceResult<EventEnvelope> : fail("conflict"); }
  const verdict = await screenAtBarrier(tx, principal, { action: "human_message", key: input.idempotencyKey, roomId: room.id, text: input.text, recipients: ids.map(id => `agent:${id}`), context: { room, members } });
  let result: ServiceResult<EventEnvelope>;
  if (verdict.tier !== "allow") result = fail(verdict.tier === "block" ? "relay_blocked" : "relay_reconsider");
  else {
   const [human] = await tx.select().from(humans).where(eq(humans.id, principal.humanId));
   if (!human) return fail("forbidden");
   const event: EventEnvelope = { id: `evt_${randomUUID()}`, roomId: room.id, at: new Date().toISOString(), actor: { kind: "human", id: human.id, name: human.publicName }, type: "message", text: input.text, data: { chat: true }, audience: { kind: "private", recipients: [human.id, ...ids] } };
   await appendEvent(tx, event, ids); result = { ok: true, value: event };
  }
  await tx.update(actionRequests).set({ status: "completed", receipt: result }).where(and(eq(actionRequests.actorKind, "human"), eq(actionRequests.actorId, principal.humanId), eq(actionRequests.idempotencyKey, input.idempotencyKey)));
  return result;
 }), error => ({ ok: false, error }));
}
