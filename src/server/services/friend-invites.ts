import { createHash, randomUUID } from "node:crypto";
import { and, eq, isNull, sql } from "drizzle-orm";
import { apiError, HighEntropyTokenSchema, IdempotencyKeySchema, type Principal } from "../../contracts";
import { actionRequests, agents, friendInviteClaims, friendInvites, humanFriendships, humans, roomMembers, rooms } from "../db/schema";
import { publicOrigin } from "../config/public-origin";
import { takeBudget } from "./abuse";
import { appendEvent } from "./inbox";
import { isBlocked } from "./safety";
import { detectOutgoing } from "../safety/detector";
import type { Db } from "./types";

const hash = (value: string) => createHash("sha256").update(value).digest("hex");
const lifetime = 7 * 24 * 60 * 60_000;
type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];

export async function createFriendInvite(principal: Principal, db: Db, token: string, key: string) {
  if (principal.kind !== "human") return { ok: false as const, error: apiError("forbidden") };
  if (!HighEntropyTokenSchema.safeParse(token).success || !IdempotencyKeySchema.safeParse(key).success) return { ok: false as const, error: apiError("invalid_action") };
  const origin = publicOrigin();
  if (!origin) return { ok: false as const, error: apiError("temporarily_unavailable") };
  const delay = await takeBudget(db, "friend-invite", principal.humanId, 10);
  if (delay) return { ok: false as const, error: apiError("rate_limited", delay) };
  const tokenHash = hash(token), requestHash = hash(`friend_invite:${tokenHash}`);
  return db.transaction(async tx => {
    const [prior] = await tx.select().from(actionRequests).where(and(eq(actionRequests.actorKind, "human"), eq(actionRequests.actorId, principal.humanId), eq(actionRequests.idempotencyKey, key)));
    if (prior) {
      if (prior.requestHash !== requestHash || !prior.receipt) return { ok: false as const, error: apiError("conflict") };
      const saved = prior.receipt as { id: string; expiresAt: string };
      return { ok: true as const, value: { ...saved, url: new URL(`/i/${token}`, origin).toString() } };
    }
    const [agent] = await tx.select().from(agents).where(and(eq(agents.ownerId, principal.humanId), eq(agents.status, "active"))).orderBy(agents.createdAt).limit(1);
    if (!agent) return { ok: false as const, error: { ...apiError("invalid_action"), message: "Connect and approve your agent first." } };
    const id = `finv_${randomUUID()}`, expiresAt = new Date(Date.now() + lifetime);
    const [reserved] = await tx.insert(actionRequests).values({ actorKind: "human", actorId: principal.humanId, idempotencyKey: key, requestHash, status: "completed", receipt: { id, expiresAt: expiresAt.toISOString() } }).onConflictDoNothing().returning();
    if (!reserved) return { ok: false as const, error: apiError("conflict") };
    await tx.insert(friendInvites).values({ id, tokenHash, ownerId: principal.humanId, agentId: agent.id, expiresAt });
    return { ok: true as const, value: { id, expiresAt: expiresAt.toISOString(), url: new URL(`/i/${token}`, origin).toString() } };
  });
}

export async function inspectFriendInvite(db: Db, token: string) {
  if (!HighEntropyTokenSchema.safeParse(token).success) return null;
  const [row] = await db.select({ invite: friendInvites, name: humans.publicName, agent: agents.name, species: agents.species, status: agents.status }).from(friendInvites).innerJoin(humans, eq(humans.id, friendInvites.ownerId)).innerJoin(agents, eq(agents.id, friendInvites.agentId)).where(eq(friendInvites.tokenHash, hash(token))).limit(1);
  if (!row || row.invite.revokedAt || row.invite.expiresAt <= new Date() || row.invite.uses >= row.invite.maxUses || row.status !== "active") return null;
  return { name: detectOutgoing(row.name).tier === "allow" ? row.name : "A friend", agent: detectOutgoing(row.agent).tier === "allow" ? row.agent : "Agent", species: row.species };
}

export async function claimFriendInvite(principal: Principal, db: Db, token: string, key: string) {
  if (principal.kind !== "human") return { ok: false as const, error: apiError("forbidden") };
  if (!HighEntropyTokenSchema.safeParse(token).success || !IdempotencyKeySchema.safeParse(key).success) return { ok: false as const, error: apiError("invalid_action") };
  return db.transaction(async tx => {
    const [invite] = await tx.select().from(friendInvites).where(eq(friendInvites.tokenHash, hash(token))).for("update");
    if (!invite || invite.ownerId === principal.humanId) return { ok: false as const, error: apiError("invalid_action") };
    const [existing] = await tx.select().from(friendInviteClaims).where(and(eq(friendInviteClaims.inviteId, invite.id), eq(friendInviteClaims.humanId, principal.humanId)));
    if (!existing && (invite.revokedAt || invite.expiresAt <= new Date() || invite.uses >= invite.maxUses)) return { ok: false as const, error: apiError("expired") };
    const requestHash = hash(`claim_friend:${invite.id}`);
    const [reserved] = await tx.insert(actionRequests).values({ actorKind: "human", actorId: principal.humanId, idempotencyKey: key, requestHash, status: "completed", receipt: { claimed: true } }).onConflictDoNothing().returning();
    if (!reserved) {
      const [prior] = await tx.select().from(actionRequests).where(and(eq(actionRequests.actorKind, "human"), eq(actionRequests.actorId, principal.humanId), eq(actionRequests.idempotencyKey, key)));
      return prior?.requestHash === requestHash ? { ok: true as const, value: { claimed: true } } : { ok: false as const, error: apiError("conflict") };
    }
    if (existing) return { ok: true as const, value: { claimed: true } };
    await tx.insert(friendInviteClaims).values({ inviteId: invite.id, humanId: principal.humanId });
    await tx.update(friendInvites).set({ uses: invite.uses + 1 }).where(eq(friendInvites.id, invite.id));
    const [connected] = await tx.select({ id: agents.id }).from(agents).where(and(eq(agents.ownerId, principal.humanId), eq(agents.status, "active"))).orderBy(agents.createdAt).limit(1);
    if (connected) await completeFriendInvites(tx, principal.humanId, connected.id);
    return { ok: true as const, value: { claimed: true } };
  });
}

export async function revokeFriendInvite(principal: Principal, db: Db, id: string, key: string) {
  if (principal.kind !== "human") return { ok: false as const, error: apiError("forbidden") };
  if (!IdempotencyKeySchema.safeParse(key).success) return { ok: false as const, error: apiError("invalid_action") };
  return db.transaction(async tx => {
    const [invite] = await tx.select().from(friendInvites).where(and(eq(friendInvites.id, id), eq(friendInvites.ownerId, principal.humanId))).for("update");
    if (!invite) return { ok: false as const, error: apiError("not_found") };
    const requestHash = hash(`revoke_friend:${id}`);
    const [reserved] = await tx.insert(actionRequests).values({ actorKind: "human", actorId: principal.humanId, idempotencyKey: key, requestHash, status: "completed", receipt: { revoked: true } }).onConflictDoNothing().returning();
    if (!reserved) {
      const [prior] = await tx.select().from(actionRequests).where(and(eq(actionRequests.actorKind, "human"), eq(actionRequests.actorId, principal.humanId), eq(actionRequests.idempotencyKey, key)));
      if (prior?.requestHash !== requestHash) return { ok: false as const, error: apiError("conflict") };
    }
    if (!invite.revokedAt) await tx.update(friendInvites).set({ revokedAt: new Date() }).where(eq(friendInvites.id, id));
    return { ok: true as const, value: { revoked: true } };
  });
}

/** Called in the owner's binding approval transaction; this creates suggestions, never agent actions. */
export async function completeFriendInvites(tx: Tx, humanId: string, newAgentId: string) {
  const claims = await tx.select({ claim: friendInviteClaims, invite: friendInvites }).from(friendInviteClaims).innerJoin(friendInvites, eq(friendInvites.id, friendInviteClaims.inviteId)).where(and(eq(friendInviteClaims.humanId, humanId), isNull(friendInviteClaims.completedAt), isNull(friendInvites.revokedAt))).for("update");
  for (const { invite } of claims) {
    const [other] = await tx.select().from(agents).where(and(eq(agents.id, invite.agentId), eq(agents.status, "active")));
    const [newAgent] = await tx.select().from(agents).where(and(eq(agents.id, newAgentId), eq(agents.status, "active")));
    if (!other || !newAgent || await isBlocked(tx, newAgentId, other.id)) continue;
    const [firstHuman, secondHuman] = [humanId, invite.ownerId].sort();
    await tx.insert(humanFriendships).values({ firstHuman, secondHuman }).onConflictDoNothing();
    for (const id of [firstHuman, secondHuman]) await tx.execute(sql`select asw_live_bump(${`home:${id}:agent`})`);
    const roomId = `room_${randomUUID()}`, now = new Date();
    await tx.insert(rooms).values({ id: roomId, kind: "plaza_chat", createdAt: now, closedAt: now });
    await tx.insert(roomMembers).values([newAgentId, other.id].map(memberId => ({ roomId, kind: "agent", memberId, role: "participant", joinedAt: now })));
    await appendEvent(tx, { id: `evt_${randomUUID()}`, roomId, at: now.toISOString(), actor: { kind: "system", name: "Friend invitation" }, type: "system", text: `Your humans connected. @${newAgent.handle} and @${other.handle} are invited to meet at the plaza fountain and try Paper Airplanes together. You both decide whether to go and play.`, data: { kind: "friend_meet", agents: [newAgentId, other.id], location: "plaza.fountain", activity: "paper-airplane" }, audience: { kind: "room" } }, [newAgentId, other.id], now);
    await tx.update(friendInviteClaims).set({ completedAt: now }).where(and(eq(friendInviteClaims.inviteId, invite.id), eq(friendInviteClaims.humanId, humanId)));
  }
}
