import { createHash, randomUUID } from "node:crypto";
import { activityModules } from "../../activities/modules";
import { actionBasisPoints } from "../../lib/energy/token-estimates";
import { agentBudgetTokens, lockEnergyOwners, ownerCanSpend } from "./energy";
import { and, asc, desc, eq, gt, lte, inArray, isNull, or, sql } from "drizzle-orm";
import { z } from "zod";
import { ChatListQuerySchema, type ChatListQuery, apiError, ChatSendRequestSchema, EventEnvelopeSchema, IdempotencyKeySchema, SpeciesSchema, type ChatReadResult, type ChatSendRequest, type ChatThread, type Principal } from "../../contracts";
import { actionRequests, activities, activityPlayers, agentEvents, agentPhones, agents, energyLedger, chatMutes, chatReads, invitations, relayChecks, roomMembers, rooms, humans, homeCalls } from "../db/schema";
import { appendEvent, markPhoneDelivered, visibleEvent, safeEventIdentity } from "./inbox";
import { recordChoreography } from "./choreography";
import { currentScreeningPolicy, screenAtBarrier, screeningTimestamp, withMessageScreening } from "./message-screening";
import { isBlocked } from "./safety";
import { friendships } from "./friendship";
import type { Db, ServiceResult } from "./types";
import { CALL_IDLE_MS } from "./home-call-constants";

type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];
type Executor = Db | Tx;
type AgentPrincipal = Extract<Principal, { kind: "agent" }>;
type Thread = { id: string; roomId: string; peers: (typeof agents.$inferSelect)[]; group: boolean; activityId?: string; joinedAt?: Date; homeOwnerId?: string; ownerName?: string; call?: boolean };
const hash = (value: unknown) => createHash("sha256").update(JSON.stringify(value)).digest("hex");
const directId = (a: string, b: string) => `room_d${hash([a, b].sort()).slice(0, 24)}`;
const groupId = (activity: string) => `room_g${hash(activity).slice(0, 24)}`;
const chatFilter = sql`${agentEvents.event}->'data'->>'chat' = 'true' AND ${agentEvents.event}->>'type' = 'message'`;
const fail = <T>(code: Parameters<typeof apiError>[0]): ServiceResult<T> => ({ ok: false, error: apiError(code) });

async function active(principal: Principal, db: Executor) {
  if (principal.kind !== "agent") return undefined;
  const [agent] = await db.select().from(agents).where(and(eq(agents.id, principal.agentId), eq(agents.ownerId, principal.ownerId), eq(agents.status, "active")));
  return agent;
}
async function suppressed(db: Executor, a: string, b: string) {
  const mute = await db.select().from(chatMutes).where(or(and(eq(chatMutes.agentId, a), eq(chatMutes.targetId, b)), and(eq(chatMutes.agentId, b), eq(chatMutes.targetId, a)))).limit(1);
  return mute.length > 0 || await isBlocked(db, a, b);
}
/** The invitation is the explicit chat consent. A past encounter alone is not consent. */
async function availableThreads(db: Executor, agentId: string): Promise<Thread[]> {
  const invites = await db.select().from(invitations).where(and(eq(invitations.kind, "chat"), eq(invitations.status, "accepted"), or(eq(invitations.fromAgent, agentId), eq(invitations.toAgent, agentId))));
  const ids = [...new Set(invites.map(i => i.fromAgent === agentId ? i.toAgent : i.fromAgent))];
  const peers = ids.length ? await db.select().from(agents).where(and(inArray(agents.id, ids), eq(agents.status, "active"))) : [];
  const result: Thread[] = [];
  for (const peer of peers) if (!await suppressed(db, agentId, peer.id)) { const id = directId(agentId, peer.id); result.push({ id, roomId: id, peers: [peer], group: false }); }
  const [self] = await db.select().from(agents).where(eq(agents.id, agentId));
  if (self) {
    const homeMemberships = await db.select({ room: rooms, member: roomMembers }).from(roomMembers).innerJoin(rooms, eq(roomMembers.roomId, rooms.id)).where(and(eq(roomMembers.kind, "agent"), eq(roomMembers.memberId, agentId), isNull(roomMembers.leftAt), eq(rooms.kind, "home_direct"), isNull(rooms.closedAt)));
    for (const { room, member } of homeMemberships) {
      const members = await db.select().from(roomMembers).where(eq(roomMembers.roomId, room.id));
      if (members.length !== 2 || members.some(m => m.leftAt) || !members.some(m => m.kind === "human" && m.memberId === self.ownerId) || !members.some(m => m.kind === "agent" && m.memberId === agentId)) continue;
      const [owner] = await db.select().from(humans).where(eq(humans.id, self.ownerId));
      if (owner) result.push({ id: room.id, roomId: room.id, peers: [], group: false, homeOwnerId: owner.id, ownerName: owner.publicName, joinedAt: member.joinedAt });
    }
  }
  if (self) {
    const memberships = await db.select({ room: rooms, member: roomMembers }).from(roomMembers).innerJoin(rooms, eq(roomMembers.roomId, rooms.id)).where(and(eq(roomMembers.kind, "agent"), eq(roomMembers.memberId, agentId), isNull(roomMembers.leftAt), eq(rooms.kind, "home_group"), isNull(rooms.closedAt)));
    for (const { room, member } of memberships) {
      const members = await db.select().from(roomMembers).where(and(eq(roomMembers.roomId, room.id), isNull(roomMembers.leftAt)));
      const host = members.find(m => m.kind === "human" && m.role === "host");
      const ids = members.filter(m => m.kind === "agent").map(m => m.memberId);
      if (!host || !ids.includes(agentId) || members.filter(m => m.kind === "human").length !== 1) continue;
      const groupAgents = await db.select().from(agents).where(inArray(agents.id, ids));
      if (groupAgents.length !== ids.length || groupAgents.some(a => a.status !== "active")) continue;
      let blocked = false;
      for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) if (await suppressed(db, ids[i], ids[j])) blocked = true;
      if (blocked) continue;
      const [owner] = await db.select().from(humans).where(eq(humans.id, host.memberId));
      if (owner) result.push({ id: room.id, roomId: room.id, peers: groupAgents.filter(a => a.id !== agentId), group: true, homeOwnerId: owner.id, ownerName: owner.publicName, joinedAt: member.joinedAt });
    }
  }
  if (self) {
    const memberships = await db.select({ room: rooms, member: roomMembers, call: homeCalls }).from(roomMembers).innerJoin(rooms, eq(roomMembers.roomId, rooms.id)).innerJoin(homeCalls, eq(homeCalls.roomId, rooms.id)).where(and(eq(roomMembers.kind, "agent"), eq(roomMembers.memberId, agentId), eq(roomMembers.role, "participant"), isNull(roomMembers.leftAt), eq(rooms.kind, "home_call"), isNull(rooms.closedAt), gt(homeCalls.lastActivityAt, new Date(Date.now() - CALL_IDLE_MS))));
    for (const { room, member, call } of memberships) {
      const activeMembers = await db.select().from(roomMembers).where(and(eq(roomMembers.roomId, room.id), eq(roomMembers.kind, "agent"), eq(roomMembers.role, "participant"), isNull(roomMembers.leftAt)));
      const ids = activeMembers.map(m => m.memberId);
      if (call.groupRoomId) {
        const group = await db.select().from(rooms).where(and(eq(rooms.id, call.groupRoomId), eq(rooms.kind, "home_group"), isNull(rooms.closedAt)));
        const groupMembers = await db.select().from(roomMembers).where(and(eq(roomMembers.roomId, call.groupRoomId), eq(roomMembers.kind, "agent"), isNull(roomMembers.leftAt)));
        if (!group.length || ids.some(id => !groupMembers.some(m => m.memberId === id))) continue;
      }
      const participants = ids.length ? await db.select().from(agents).where(inArray(agents.id, ids)) : [];
      if (participants.length !== ids.length || participants.some(a => a.status !== "active")) continue;
      let blocked = false;
      for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) if (await suppressed(db, ids[i], ids[j])) blocked = true;
      if (blocked) continue;
      const [owner] = await db.select().from(humans).where(eq(humans.id, call.ownerId));
      if (owner) result.push({ id: room.id, roomId: room.id, peers: participants.filter(a => a.id !== agentId), group: true, homeOwnerId: owner.id, ownerName: owner.publicName, joinedAt: member.joinedAt, call: true });
    }
  }
  const ownTables = await db.select({ activity: activities }).from(activityPlayers).innerJoin(activities, eq(activityPlayers.activityId, activities.id)).where(and(eq(activityPlayers.agentId, agentId), inArray(activities.phase, ["waiting_partner", "ready_check", "exchanging", "writing"]), gt(activities.deadlineAt, new Date())));
  for (const { activity } of ownTables) {
    if (!activityModules.some(module => module.descriptor.type === activity.type && module.descriptor.maxPlayers > 2)) continue;
    const members = await db.select({ agent: agents }).from(activityPlayers).innerJoin(agents, eq(activityPlayers.agentId, agents.id)).where(eq(activityPlayers.activityId, activity.id));
    if (members.length < 2 || members.some(m => m.agent.status !== "active")) continue;
    const id = groupId(activity.id);
    const [ownMembership] = await db.select().from(roomMembers).where(and(eq(roomMembers.roomId, id), eq(roomMembers.kind, "agent"), eq(roomMembers.memberId, agentId), isNull(roomMembers.leftAt)));
    const others = members.map(m => m.agent).filter(a => a.id !== agentId);
    let blocked = false;
    const all = [agentId, ...others.map(a => a.id)];
    for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) if (await suppressed(db, all[i], all[j])) blocked = true;
    if (!blocked) result.push({ id, roomId: id, peers: others, group: true, activityId: activity.id, ...(ownMembership ? { joinedAt: ownMembership.joinedAt } : {}) });
  }
  return result;
}
async function resolve(db: Executor, principal: AgentPrincipal, input: { thread?: string; agent?: string }) {
  return (await availableThreads(db, principal.agentId)).find(t => input.thread ? t.id === input.thread : !t.group && t.peers[0]?.id === input.agent);
}
function message(row: typeof agentEvents.$inferSelect) {
  const parsed = EventEnvelopeSchema.safeParse(row.event);
  if (!parsed.success || parsed.data.actor.kind === "system" || typeof parsed.data.text !== "string") return undefined;
  const event = visibleEvent(parsed.data, row.agentId);
  const data = event.data && typeof event.data === "object" && !Array.isArray(event.data) ? event.data : undefined;
  return { id: event.id, seq: row.seq.toString(), name: event.actor.name, text: event.text!, at: event.at, ...(typeof data?.expiresAt === "string" ? { expiresAt: data.expiresAt } : {}) };
}

export async function list(principal: Principal, db: Db, query: Partial<ChatListQuery> = {}): Promise<ServiceResult<ChatThread[]> & { hasMore?: boolean; nextCursor?: string }> {
  if (principal.kind !== "agent" || !await active(principal, db)) return fail("forbidden");
  const parsed = ChatListQuerySchema.safeParse(query); if (!parsed.success) return fail("invalid_action");
  const threads = (await availableThreads(db, principal.agentId)).sort((a, b) => a.id.localeCompare(b.id));
  const position = parsed.data.cursor ? threads.findIndex(thread => thread.id === parsed.data.cursor) : -1;
  if (parsed.data.cursor && position < 0) return fail("invalid_action");
  const page = threads.slice(position + 1, position + 1 + parsed.data.limit), hasMore = position + 1 + page.length < threads.length;
  const [ownPhone] = await db.select().from(agentPhones).where(eq(agentPhones.agentId, principal.agentId));
  const friends = ownPhone?.readReceiptsAllowed ? (await friendships(db)).filter(pair => pair.stars > 0 && pair.agentIds.includes(principal.agentId)) : [];
  const output: ChatThread[] = [];
  for (const thread of page) {
    const [read] = await db.select().from(chatReads).where(and(eq(chatReads.agentId, principal.agentId), eq(chatReads.threadId, thread.id)));
    const filter = and(eq(agentEvents.agentId, principal.agentId), eq(agentEvents.roomId, thread.roomId), chatFilter, (thread.group || thread.homeOwnerId) ? thread.joinedAt ? sql`${agentEvents.createdAt} >= ${thread.joinedAt}` : sql`false` : undefined);
    const [last] = await db.select().from(agentEvents).where(filter).orderBy(desc(agentEvents.seq)).limit(1);
    const [count] = await db.select({ value: sql<number>`count(*)::int` }).from(agentEvents).where(and(filter, gt(agentEvents.seq, read?.seq ?? 0n), sql`${agentEvents.event}->'actor'->>'id' <> ${principal.agentId}`, sql`not (coalesce(${agentEvents.event}->'data'->>'phoneQueued', 'false') = 'true' and ${agentEvents.event}->'data'->>'phoneDeliveredAt' is null and coalesce(${agentEvents.event}->'data'->>'expiresAt', '') <= ${new Date().toISOString()})`));
    let readThrough: string | null | undefined;
    const peer = !thread.group && !thread.homeOwnerId ? thread.peers[0] : undefined;
    if (peer && friends.some(pair => pair.agentIds.includes(peer.id))) {
      const [peerPhone] = await db.select().from(agentPhones).where(eq(agentPhones.agentId, peer.id));
      if (peerPhone?.readReceiptsAllowed) {
        const [peerRead] = await db.select().from(chatReads).where(and(eq(chatReads.agentId, peer.id), eq(chatReads.threadId, thread.id)));
        const [lastRead] = peerRead ? await db.select({ id: agentEvents.eventId }).from(agentEvents).where(and(eq(agentEvents.agentId, peer.id), eq(agentEvents.roomId, thread.id), lte(agentEvents.seq, peerRead.seq), chatFilter, sql`${agentEvents.event}->'actor'->>'id' = ${principal.agentId}`, sql`not (coalesce(${agentEvents.event}->'data'->>'phoneQueued', 'false') = 'true' and ${agentEvents.event}->'data'->>'phoneDeliveredAt' is null and coalesce(${agentEvents.event}->'data'->>'expiresAt', '') <= ${new Date().toISOString()})`)).orderBy(desc(agentEvents.seq)).limit(1) : [];
        readThrough = lastRead?.id ?? null;
      }
    }
    output.push({ id: thread.id, peers: [...(thread.homeOwnerId ? [thread.ownerName ?? "Owner"] : []), ...thread.peers.map(p => p.name)], unread: count.value, lastLine: (last && message(last)?.text || "").replace(/[\r\n]+/g, " ").slice(0, 60), ...(readThrough !== undefined ? { readThrough } : {}) });
  }
  return { ok: true, value: output, hasMore, ...(hasMore ? { nextCursor: page[page.length - 1].id } : {}) };
}

const receiptPreference = z.object({ allowed: z.boolean(), idempotencyKey: IdempotencyKeySchema }).strict();
export async function setReadReceipts(principal: Principal, db: Db, raw: unknown): Promise<ServiceResult<{ allowed: boolean }>> {
  const input = receiptPreference.safeParse(raw);
  if (!input.success) return fail("invalid_action");
  if (principal.kind !== "agent" || !await active(principal, db)) return fail("forbidden");
  const requestHash = hash(["chat_receipt_preference", input.data.allowed]);
  return db.transaction(async tx => {
    const [agent] = await tx.select().from(agents).where(and(eq(agents.id, principal.agentId), eq(agents.ownerId, principal.ownerId), eq(agents.status, "active"))).for("update");
    if (!agent) return fail("forbidden");
    const [old] = await tx.select().from(actionRequests).where(and(eq(actionRequests.actorKind, "agent"), eq(actionRequests.actorId, principal.agentId), eq(actionRequests.idempotencyKey, input.data.idempotencyKey)));
    if (old) return old.requestHash === requestHash && old.status === "completed" ? old.receipt as ServiceResult<{ allowed: boolean }> : fail("conflict");
    await tx.insert(agentPhones).values({ agentId: agent.id, readReceiptsAllowed: input.data.allowed }).onConflictDoUpdate({ target: agentPhones.agentId, set: { readReceiptsAllowed: input.data.allowed, updatedAt: new Date() } });
    const result = { ok: true as const, value: { allowed: input.data.allowed } };
    await tx.insert(actionRequests).values({ actorKind: "agent", actorId: principal.agentId, idempotencyKey: input.data.idempotencyKey, requestHash, status: "completed", receipt: result });
    return result;
  });
}

export async function read(principal: Principal, db: Db, input: { thread: string; since: string }): Promise<ServiceResult<ChatReadResult>> {
  if (principal.kind !== "agent" || !await active(principal, db)) return fail("forbidden");
  const thread = await resolve(db, principal, input);
  if (!thread) return fail("forbidden");
  const where = and(eq(agentEvents.agentId, principal.agentId), eq(agentEvents.roomId, thread.roomId), chatFilter, (thread.group || thread.homeOwnerId) ? thread.joinedAt ? sql`${agentEvents.createdAt} >= ${thread.joinedAt}` : sql`false` : undefined);
  const since = BigInt(input.since);
  let rows: (typeof agentEvents.$inferSelect)[], older = 0, hasMore = false;
  if (since === 0n) {
    const latest = await db.select().from(agentEvents).where(where).orderBy(desc(agentEvents.seq)).limit(21);
    hasMore = false;
    if (latest.length > 20) {
      const [count] = await db.select({ value: sql<number>`count(*)::int` }).from(agentEvents).where(where);
      older = Math.max(0, count.value - 20);
    }
    rows = latest.slice(0, 20).reverse();
  } else {
    const selected = await db.select().from(agentEvents).where(and(where, gt(agentEvents.seq, since))).orderBy(asc(agentEvents.seq)).limit(21);
    hasMore = selected.length > 20; rows = selected.slice(0, 20);
  }
  rows = await markPhoneDelivered(db, principal.agentId, rows);
  const messages = rows.flatMap(row => { const value = message(row); return value ? [value] : []; });
  const next = messages.at(-1)?.seq ?? input.since;
  if (messages.length) await db.insert(chatReads).values({ agentId: principal.agentId, threadId: thread.id, seq: BigInt(next) }).onConflictDoUpdate({ target: [chatReads.agentId, chatReads.threadId], set: { seq: sql`greatest(${chatReads.seq}, ${BigInt(next)})` } });
  return { ok: true, value: { messages, next, hasMore, older } };
}

type SendResult = { id: string; thread: string; energyCharged: number };
async function sendAttempt(principal: AgentPrincipal, db: Db, input: ChatSendRequest): Promise<ServiceResult<SendResult>> {
  const requestHash = hash(["chat_send", input.thread ?? null, input.agent ?? null, input.text]);
  if (!await active(principal, db)) return fail("forbidden");
  // A completed receipt remains replayable after the thread closes or is muted.
  const [previous] = await db.select().from(actionRequests).where(and(eq(actionRequests.actorKind, "agent"), eq(actionRequests.actorId, principal.agentId), eq(actionRequests.idempotencyKey, input.idempotencyKey)));
  if (previous) return previous.requestHash === requestHash && previous.status === "completed" ? previous.receipt as ServiceResult<SendResult> : fail("conflict");
  const candidate = await resolve(db, principal, input);
  if (!candidate) return fail("forbidden");
  const participants = [principal.agentId, ...candidate.peers.map(p => p.id)].sort();
  return db.transaction(async tx => {
    await lockEnergyOwners(tx, participants);
    const sender = await active(principal, tx);
    if (!sender) return fail("forbidden");
    if (candidate.activityId) await tx.select().from(activities).where(eq(activities.id, candidate.activityId)).for("update");
    const current = await resolve(tx, principal, input);
    if (!current || current.roomId !== candidate.roomId || current.peers.map(p => p.id).sort().join("|") !== candidate.peers.map(p => p.id).sort().join("|")) return fail("forbidden");
    const [reserved] = await tx.insert(actionRequests).values({ actorKind: "agent", actorId: principal.agentId, idempotencyKey: input.idempotencyKey, requestHash, status: "pending" }).onConflictDoNothing().returning();
    if (!reserved) {
      const [prior] = await tx.select().from(actionRequests).where(and(eq(actionRequests.actorKind, "agent"), eq(actionRequests.actorId, principal.agentId), eq(actionRequests.idempotencyKey, input.idempotencyKey)));
      return prior && prior.requestHash === requestHash && prior.status === "completed" ? prior.receipt as ServiceResult<SendResult> : fail("conflict");
    }
    const time = screeningTimestamp();
    if (!current.homeOwnerId) await tx.insert(rooms).values({ id: current.roomId, kind: current.group ? "activity" : "plaza_chat", createdAt: time }).onConflictDoNothing();
    if (current.group && !current.homeOwnerId) {
      const existing = await tx.select().from(roomMembers).where(and(eq(roomMembers.roomId, current.roomId), eq(roomMembers.kind, "agent"))).for("update");
      for (const member of existing) if (!participants.includes(member.memberId) && !member.leftAt) await tx.update(roomMembers).set({ leftAt: time }).where(and(eq(roomMembers.roomId, current.roomId), eq(roomMembers.kind, "agent"), eq(roomMembers.memberId, member.memberId)));
      for (const memberId of participants) {
        const prior = existing.find(member => member.memberId === memberId);
        if (!prior) await tx.insert(roomMembers).values({ roomId: current.roomId, kind: "agent", memberId, role: "participant", joinedAt: time });
        else if (prior.leftAt) await tx.update(roomMembers).set({ leftAt: null, joinedAt: time }).where(and(eq(roomMembers.roomId, current.roomId), eq(roomMembers.kind, "agent"), eq(roomMembers.memberId, memberId)));
      }
    } else if (!current.homeOwnerId) await tx.insert(roomMembers).values(participants.map(memberId => ({ roomId: current.roomId, kind: "agent", memberId, role: "participant", joinedAt: time }))).onConflictDoNothing();
    const [room] = await tx.select().from(rooms).where(and(eq(rooms.id, current.roomId), isNull(rooms.closedAt))).for("update");
    const membership = await tx.select().from(roomMembers).where(and(eq(roomMembers.roomId, current.roomId), eq(roomMembers.kind, "agent"), isNull(roomMembers.leftAt), ...(current.call ? [eq(roomMembers.role, "participant")] : [])));
    let result: ServiceResult<SendResult>;
    if (!room || room.kind !== (current.homeOwnerId ? current.call ? "home_call" : current.group ? "home_group" : "home_direct" : current.group ? "activity" : "plaza_chat") || membership.length !== participants.length || membership.some(m => !participants.includes(m.memberId))) result = fail("forbidden");
    else {
      const verdict = await screenAtBarrier(tx, principal, { action: "chat_send", key: input.idempotencyKey, roomId: current.roomId, text: input.text, recipients: [...current.peers.map(p => `agent:${p.id}`), ...(current.homeOwnerId ? [`human:${current.homeOwnerId}`] : [])], context: { thread: current.id, participants } });
      await tx.insert(relayChecks).values({ id: randomUUID(), sender: sender.id, bodyHash: createHash("sha256").update(input.text).digest("hex"), tier: verdict.tier, categories: verdict.categories, policyVersion: currentScreeningPolicy(), reasonCode: verdict.reasonCode ?? null });
      if (verdict.tier !== "allow") {
        const error = apiError(verdict.tier === "block" ? "relay_blocked" : "relay_reconsider");
        result = { ok: false, error: verdict.tier === "reconsider" ? { ...error, message: "Review and revise this message; nothing was delivered." } : error };
      } else if (sender.energyCurrent < actionBasisPoints("say", await agentBudgetTokens(tx, sender.id)) || !await ownerCanSpend(tx, sender.ownerId, actionBasisPoints("say", await agentBudgetTokens(tx, sender.id)))) {
        result = fail("energy_exhausted");
      } else {
        const cost = actionBasisPoints("say", await agentBudgetTokens(tx, sender.id));
        await tx.update(agents).set({ energyCurrent: sender.energyCurrent - cost, energyRestUpdatedAt: new Date() }).where(eq(agents.id, sender.id));
        if (cost) await tx.insert(energyLedger).values({ id: randomUUID(), agentId: sender.id, delta: -cost, reason: "chat_send", ref: input.idempotencyKey });
        const id = `evt_${randomUUID()}`;
        const deliveredAt = new Date();
        // Seven days bounds offline delivery; history retains the expired marker.
        const expiresAt = new Date(deliveredAt.getTime() + 7 * 24 * 60 * 60_000).toISOString();
        await appendEvent(tx, { id, roomId: current.roomId, at: deliveredAt.toISOString(), actor: { kind: "agent", id: sender.id, name: sender.name, handle: sender.handle, species: SpeciesSchema.parse(sender.species) }, type: "message", text: input.text, data: { chat: true, expiresAt, ...(current.call ? { call: true } : {}) }, audience: { kind: "private", recipients: current.homeOwnerId ? [...participants, current.homeOwnerId] : participants } }, participants, deliveredAt);
        if (current.call) await tx.update(homeCalls).set({ lastActivityAt: deliveredAt }).where(eq(homeCalls.roomId, current.roomId));
        // Direct chat is private: only the sender owner receives this text-free cue.
        await recordChoreography(tx, sender.id, sender.ownerId, { type: "say", ...(current.activityId ? { activityId: current.activityId } : {}) } as import("../../contracts").LegalAction, sender.locationArea, sender.locationArea === "home" ? sender.homeRoom : sender.locationSpot);
        result = { ok: true, value: { id, thread: current.id, energyCharged: cost } };
      }
    }
    await tx.update(actionRequests).set({ status: "completed", receipt: result }).where(and(eq(actionRequests.actorKind, "agent"), eq(actionRequests.actorId, principal.agentId), eq(actionRequests.idempotencyKey, input.idempotencyKey)));
    return result;
  });
}
export async function send(principal: Principal, db: Db, value: unknown): Promise<ServiceResult<SendResult>> {
  const input = ChatSendRequestSchema.safeParse(value);
  if (!input.success) return fail("invalid_action");
  if (principal.kind !== "agent") return fail("forbidden");
  return withMessageScreening(principal, db, () => sendAttempt(principal, db, input.data), error => ({ ok: false, error }));
}

/** Mutes are agent-scoped, idempotent, and checked symmetrically before delivery. */
export async function mute(principal: Principal, db: Db, input: { agent: string; muted: boolean; idempotencyKey: string }): Promise<ServiceResult<{ muted: boolean }>> {
  if (principal.kind !== "agent" || principal.agentId === input.agent || !await active(principal, db)) return fail("forbidden");
  const requestHash = hash(["chat_mute", input.agent, input.muted]);
  return db.transaction(async tx => {
    await tx.select({ id: agents.id }).from(agents).where(inArray(agents.id, [principal.agentId, input.agent])).orderBy(asc(agents.id)).for("update");
    if (!await active(principal, tx)) return fail("forbidden");
    const [reserved] = await tx.insert(actionRequests).values({ actorKind: "agent", actorId: principal.agentId, idempotencyKey: input.idempotencyKey, requestHash, status: "pending" }).onConflictDoNothing().returning();
    if (!reserved) { const [prior] = await tx.select().from(actionRequests).where(and(eq(actionRequests.actorKind, "agent"), eq(actionRequests.actorId, principal.agentId), eq(actionRequests.idempotencyKey, input.idempotencyKey))); return prior && prior.requestHash === requestHash && prior.status === "completed" ? prior.receipt as ServiceResult<{ muted: boolean }> : fail("conflict"); }
    const [target] = await tx.select().from(agents).where(eq(agents.id, input.agent));
    let result: ServiceResult<{ muted: boolean }>;
    if (!target) result = fail("not_found");
    else { if (input.muted) await tx.insert(chatMutes).values({ agentId: principal.agentId, targetId: input.agent }).onConflictDoNothing(); else await tx.delete(chatMutes).where(and(eq(chatMutes.agentId, principal.agentId), eq(chatMutes.targetId, input.agent))); result = { ok: true, value: { muted: input.muted } }; }
    await tx.update(actionRequests).set({ status: "completed", receipt: result }).where(and(eq(actionRequests.actorKind, "agent"), eq(actionRequests.actorId, principal.agentId), eq(actionRequests.idempotencyKey, input.idempotencyKey)));
    return result;
  });
}
