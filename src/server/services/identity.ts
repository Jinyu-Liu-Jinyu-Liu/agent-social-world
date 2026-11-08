import { completeFriendInvites } from "./friend-invites";
import { screenPublicBootstrap } from "./message-screening";
import { rememberPrincipal } from "./principal-proof";
import { publicOrigin } from "../config/public-origin";
import { createHash, randomBytes, randomInt, randomUUID, scrypt as scryptCallback, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { and, eq, gt, inArray, isNull, ne } from "drizzle-orm";
import { apiError, HumanSchema, AgentSchema, CityLocationSchema, PlazaRangeKmSchema, TimeZoneSchema, AgentClaimRequestSchema, AgentBindingSchema, HighEntropyTokenSchema } from "../../contracts";
import { actionRequests, activities, activityPlayers, agents, agentBindings, agentCredentials, agentInvites, humanSessions, humans, oauthGrants, worldMovements } from "../db/schema";
import type { Principal, Human, HumanLocation, PlazaRangeKm, SignUpRequest, AgentInvite, CreateAgentInvite, AgentClaimRequest, AgentCredentials, AgentBinding, Agent, PublicCard, EnergySettings, TimeZone } from "../../contracts";
import { detectOutgoing } from "../safety/detector";
import { agentBudgetTokens, energyView } from "./energy";
import { terminateActivity } from "./activities";
import { nextLocalMidnight } from "./budget";
import { notImplemented, type Db, type ServiceResult, type BootstrapPrincipal, type WriteOptions, type HumanSession } from "./types";

const scrypt = promisify(scryptCallback);
const sha = (value: string) => createHash("sha256").update(value).digest("hex");
export const SESSION_SECONDS = 7 * 24 * 60 * 60;
const SESSION_MS = SESSION_SECONDS * 1000;
export const HOUSEHOLD_AGENT_LIMIT = 6;
const householdFull = () => ({ ...apiError("conflict"), message: "This household already has six agents. Revoke an agent before adding another." });
function humanValue(row: typeof humans.$inferSelect): Human {
  return HumanSchema.parse({ id: row.id, publicName: row.publicName, location: { lat: Math.round(row.latitude * 10) / 10, lng: Math.round(row.longitude * 10) / 10, label: row.placeLabel }, ...(!row.locationSet ? { locationSet: false } : {}), plazaRangeKm: row.plazaRangeKm, timezone: row.timezone, spectatorLinesAllowed: row.spectatorLinesAllowed, ...(row.householdPublic ? { householdPublic: true } : {}), createdAt: row.createdAt.toISOString() });
}
async function passwordHash(password: string, salt = randomBytes(16).toString("hex")): Promise<string> {
  const key = await scrypt(password, salt, 64) as Buffer;
  return `scrypt:${salt}:${key.toString("hex")}`;
}
async function verifyPassword(password: string, encoded: string): Promise<boolean> {
  const [kind, salt, digest] = encoded.split(":");
  if (kind !== "scrypt" || !/^[a-f0-9]{32}$/.test(salt ?? "") || !/^[a-f0-9]{128}$/.test(digest ?? "")) return false;
  const actual = Buffer.from((await passwordHash(password, salt)).split(":")[2], "hex");
  return timingSafeEqual(actual, Buffer.from(digest, "hex"));
}

/** Create a human session; bootstrap may have no authenticated Principal. */
export async function signUpHuman(principal: BootstrapPrincipal, db: Db, input: SignUpRequest, options: { deferProfile?: boolean } = {}): Promise<ServiceResult<HumanSession>> {
  if (principal !== null) return { ok: false, error: apiError("conflict") };
  if (input.adultAttested !== true) return { ok: false, error: { ...apiError("invalid_action"), message: "You must confirm that you are 18 or older." } };
  const email = input.email.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || input.password.length < 8 || input.password.length > 1024 || input.publicName.length < 1 || input.publicName.length > 60 || (!options.deferProfile && !CityLocationSchema.safeParse(input.location).success) || !PlazaRangeKmSchema.safeParse(input.plazaRangeKm).success || !TimeZoneSchema.safeParse(input.timezone ?? "America/New_York").success) return { ok: false, error: apiError("invalid_action") };
  if (detectOutgoing(input.publicName).tier !== "allow") return { ok: false, error: apiError("relay_blocked") };
  const screeningError = await screenPublicBootstrap(input.publicName);
  if (screeningError) return { ok: false, error: screeningError };
  const token = randomBytes(32).toString("base64url"), expires = new Date(Date.now() + SESSION_MS);
  const hash = await passwordHash(input.password);
  const requestHash = sha(JSON.stringify([email, input.publicName, input.location, input.plazaRangeKm, input.timezone ?? "America/New_York"]));
  return db.transaction(async tx => {
    const [request] = await tx.insert(actionRequests).values({ actorKind: "signup", actorId: email, idempotencyKey: input.idempotencyKey, requestHash, status: "pending" }).onConflictDoNothing().returning();
    if (!request) return { ok: false as const, error: apiError("conflict") };
    const [row] = await tx.insert(humans).values({ id: `hum_${randomUUID()}`, email, adultAttestedAt: new Date(), passwordHash: hash, publicName: input.publicName, latitude: input.location.lat, longitude: input.location.lng, placeLabel: input.location.label, locationSet: !options.deferProfile, plazaRangeKm: input.plazaRangeKm, timezone: input.location.timezone ?? input.timezone ?? "America/New_York" }).onConflictDoNothing().returning();
    if (!row) { await tx.update(actionRequests).set({ status: "completed", receipt: { ok: false, error: apiError("conflict") } }).where(and(eq(actionRequests.actorKind, "signup"), eq(actionRequests.actorId, email), eq(actionRequests.idempotencyKey, input.idempotencyKey))); return { ok: false as const, error: apiError("conflict") }; }
    await tx.insert(humanSessions).values({ tokenHash: sha(token), humanId: row.id, expiresAt: expires });
    await tx.update(actionRequests).set({ status: "completed", receipt: { humanId: row.id } }).where(and(eq(actionRequests.actorKind, "signup"), eq(actionRequests.actorId, email), eq(actionRequests.idempotencyKey, input.idempotencyKey)));
    return { ok: true as const, value: { human: humanValue(row), sessionToken: token, expiresAt: expires.toISOString() } };
  });
}

/** Authenticate human credentials; never take identity from body fields. */
export async function signIn(principal: BootstrapPrincipal, db: Db, input: { email: string; password: string } & WriteOptions): Promise<ServiceResult<HumanSession>> {
  if (principal !== null || input.password.length > 1024) return { ok: false, error: apiError("conflict") };
  const email = input.email.trim().toLowerCase();
  const [row] = await db.select().from(humans).where(eq(humans.email, email));
  if (!row || !await verifyPassword(input.password, row.passwordHash)) return { ok: false, error: apiError("unauthenticated") };
  const token = randomBytes(32).toString("base64url"), expires = new Date(Date.now() + SESSION_MS);
  return db.transaction(async tx => {
    const [request] = await tx.insert(actionRequests).values({ actorKind: "signin", actorId: row.id, idempotencyKey: input.idempotencyKey, requestHash: sha(email), status: "completed", receipt: { humanId: row.id } }).onConflictDoNothing().returning();
    if (!request) return { ok: false as const, error: apiError("conflict") };
    await tx.insert(humanSessions).values({ tokenHash: sha(token), humanId: row.id, expiresAt: expires });
    return { ok: true as const, value: { human: humanValue(row), sessionToken: token, expiresAt: expires.toISOString() } };
  });
}

/** Human-only: invalidate the authenticated session. */
export async function signOut(principal: Principal, db: Db, input: WriteOptions): Promise<ServiceResult<void>> {
  return notImplemented("identity.signOut", principal, db, input);
}

/** Revoke exactly the authenticated browser session; the wire token is never persisted. */
export async function signOutSession(principal: Principal, db: Db, sessionToken: string): Promise<ServiceResult<void>> {
  if (principal.kind !== "human") return { ok: false, error: apiError("forbidden") };
  await db.delete(humanSessions).where(and(eq(humanSessions.tokenHash, sha(sessionToken)), eq(humanSessions.humanId, principal.humanId)));
  return { ok: true, value: undefined };
}

/** Human-only: issue a hashed 30-minute invite; optional agentId pins a re-pair rotation. */
export async function createAgentInvite(principal: Principal, db: Db, input: CreateAgentInvite): Promise<ServiceResult<AgentInvite>> {
  if (principal.kind !== "human") return { ok: false, error: apiError("forbidden") };
  const url = publicOrigin();
  if (!url) return { ok: false, error: apiError("temporarily_unavailable") };
  const token = randomBytes(32).toString("base64url"), expiresAt = new Date(Date.now() + 30 * 60_000);
  return db.transaction(async tx => {
    const [owner] = await tx.select({ id: humans.id }).from(humans).where(eq(humans.id, principal.humanId)).for("update");
    if (!owner) return { ok: false as const, error: apiError("forbidden") };
    if (input.agentId) {
      const [owned] = await tx.select().from(agents).where(and(eq(agents.id, input.agentId), eq(agents.ownerId, principal.humanId)));
      if (!owned) return { ok: false as const, error: apiError("forbidden") };
    }
    if (!input.agentId) {
      const current = await tx.select({ id: agents.id }).from(agents).where(and(eq(agents.ownerId, owner.id), ne(agents.status, "revoked")));
      if (current.length >= HOUSEHOLD_AGENT_LIMIT) return { ok: false as const, error: householdFull() };
    }
    const [request] = await tx.insert(actionRequests).values({ actorKind: "human", actorId: principal.humanId, idempotencyKey: input.idempotencyKey, requestHash: sha(JSON.stringify(["invite", input.agentId ?? null])), status: "completed" }).onConflictDoNothing().returning();
    if (!request) return { ok: false as const, error: apiError("conflict") };
    await tx.insert(agentInvites).values({ id: randomUUID(), tokenHash: sha(token), ownerId: principal.humanId, agentId: input.agentId, expiresAt });
    return { ok: true as const, value: { inviteUrl: new URL(`/join/${token}`, url).toString(), expiresAt: expiresAt.toISOString() } };
  });
}

/** Inspect a hashed invite without changing its state; claim remains authoritative. */
export async function peekInvite(db: Db, token: string): Promise<{ status: "valid" | "expired" | "consumed" | "unknown" }> {
  if (!HighEntropyTokenSchema.safeParse(token).success) return { status: "unknown" };
  const [invite] = await db.select({ expiresAt: agentInvites.expiresAt, consumedAt: agentInvites.consumedAt }).from(agentInvites).where(eq(agentInvites.tokenHash, sha(token))).limit(1);
  if (!invite) return { status: "unknown" };
  if (invite.consumedAt) return { status: "consumed" };
  if (invite.expiresAt <= new Date()) return { status: "expired" };
  return { status: "valid" };
}

/** Atomically consume an invite and create pending binding; bearer retry verifies the same client key hash. */
export async function claimAgent(principal: BootstrapPrincipal, db: Db, input: AgentClaimRequest): Promise<ServiceResult<AgentCredentials>> {
  const result = await claimAgentWithCookie(principal, db, input);
  return result.ok ? { ok: true, value: result.value.credentials } : result;
}

/** Browser session secret is a transport-only return value, never part of the contract receipt. */
export async function claimAgentWithCookie(principal: BootstrapPrincipal, db: Db, input: AgentClaimRequest): Promise<ServiceResult<{ credentials: AgentCredentials; browserSession?: string }>> {
  if (principal !== null || !AgentClaimRequestSchema.safeParse(input).success) return { ok: false, error: apiError("invalid_action") };
  const safeName = detectOutgoing(input.name).tier === "allow" ? input.name : "Agent";
  const baseUrl = publicOrigin();
  if (!baseUrl) return { ok: false, error: apiError("temporarily_unavailable") };
  const tokenHash = sha(input.token), keyHash = input.transport === "bearer" ? sha(input.apiKey) : null;
  const reqHash = sha(JSON.stringify([tokenHash, input.transport, keyHash, input.name, input.species, input.runtime]));
  const browserSession = input.transport === "browser" ? randomBytes(32).toString("base64url") : undefined;
  return db.transaction(async tx => {
    const [invite] = await tx.select().from(agentInvites).where(eq(agentInvites.tokenHash, tokenHash)).for("update");
    if (!invite) return { ok: false as const, error: apiError("not_found") };
    const [previous] = await tx.select().from(actionRequests).where(and(eq(actionRequests.actorKind, "claim"), eq(actionRequests.actorId, invite.id), eq(actionRequests.idempotencyKey, input.idempotencyKey)));
    if (previous) {
      if (previous.requestHash !== reqHash || input.transport !== "bearer" || !previous.receipt) return { ok: false as const, error: apiError("conflict") };
      return { ok: true as const, value: { credentials: previous.receipt as AgentCredentials } };
    }
    if (invite.consumedAt || invite.expiresAt <= new Date()) return { ok: false as const, error: apiError("expired") };
    const [owner] = await tx.select().from(humans).where(eq(humans.id, invite.ownerId)).for("update");
    if (!owner) return { ok: false as const, error: apiError("not_found") };
    let agent: typeof agents.$inferSelect | undefined;
    const current = await tx.select({ id: agents.id }).from(agents).where(and(eq(agents.ownerId, owner.id), ne(agents.status, "revoked")));
    if (!invite.agentId && current.length >= HOUSEHOLD_AGENT_LIMIT) return { ok: false as const, error: householdFull() };
    if (invite.agentId) {
      [agent] = await tx.select().from(agents).where(and(eq(agents.id, invite.agentId), eq(agents.ownerId, owner.id))).for("update");
      if (!agent || (detectOutgoing(agent.name).tier === "allow" ? agent.name : "Agent") !== safeName || agent.species !== input.species) return { ok: false as const, error: apiError("conflict") };
      if (agent.status === "revoked" && current.length >= HOUSEHOLD_AGENT_LIMIT) return { ok: false as const, error: householdFull() };
      await tx.update(agentCredentials).set({ revokedAt: new Date() }).where(and(eq(agentCredentials.agentId, agent.id), isNull(agentCredentials.revokedAt)));
      await tx.update(agentBindings).set({ status: "revoked" }).where(eq(agentBindings.agentId, agent.id));
      [agent] = await tx.update(agents).set({ status: "pending_confirmation", runtime: input.runtime, name: safeName }).where(eq(agents.id, agent.id)).returning();
    } else {
      for (let attempt = 0; attempt < 32 && !agent; attempt++) {
        const suffix = randomInt(36).toString(36) + randomInt(36).toString(36);
        [agent] = await tx.insert(agents).values({ id: `agt_${randomUUID()}`, ownerId: owner.id, name: safeName, species: input.species, handle: `${input.species}-${suffix}`, runtime: input.runtime, status: "pending_confirmation", energyMax: owner.energyMax, energyCurrent: owner.energyMax, autoRestAtPercent: owner.autoRestAtPercent, resetsAt: nextLocalMidnight(new Date(), owner.timezone) }).onConflictDoNothing().returning();
      }
      if (!agent) throw Error("Unable to allocate unique handle");
    }
    const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    const letters = "ABCDEFGHJKLMNPQRSTUVWXYZ";
    const pick = (chars: string) => chars[randomInt(chars.length)];
    const pairingCode = Array.from({ length: 4 }, () => pick(letters)).join("") + "-" + Array.from({ length: 2 }, () => pick(alphabet)).join("");
    const [binding] = await tx.insert(agentBindings).values({ id: `bnd_${randomUUID()}`, agentId: agent.id, pairingCode, status: "pending_confirmation" }).returning();
    await tx.insert(agentCredentials).values({ id: randomUUID(), agentId: agent.id, bindingId: binding.id, kind: input.transport, hash: keyHash ?? sha(browserSession!), expiresAt: input.transport === "browser" ? new Date(Date.now() + SESSION_MS) : null });
    await tx.update(agentInvites).set({ consumedAt: new Date() }).where(eq(agentInvites.id, invite.id));
    const credentials: AgentCredentials = { agentId: agent.id, binding: AgentBindingSchema.parse({ id: binding.id, agentId: agent.id, ownerId: owner.id, handle: agent.handle, pairingCode, status: "pending_confirmation", createdAt: binding.createdAt.toISOString() }), transport: input.transport, mcpUrl: new URL("/api/mcp", baseUrl).toString(), playUrl: new URL("/play", baseUrl).toString() };
    await tx.insert(actionRequests).values({ actorKind: "claim", actorId: invite.id, idempotencyKey: input.idempotencyKey, requestHash: reqHash, status: "completed", receipt: credentials });
    return { ok: true as const, value: { credentials, ...(browserSession ? { browserSession } : {}) } };
  });
}

/** The only agent read allowed for pending bindings; returns the pairing comparison code. */
export async function getBinding(principal: Principal, db: Db): Promise<ServiceResult<AgentBinding>> {
  if (principal.kind !== "agent") return { ok: false, error: apiError("forbidden") };
  const rows = await db.select({ binding: agentBindings, agent: agents }).from(agentBindings)
    .innerJoin(agents, eq(agentBindings.agentId, agents.id))
    .where(and(eq(agents.id, principal.agentId), eq(agents.ownerId, principal.ownerId)))
    .orderBy(agentBindings.createdAt);
  const row = rows.at(-1);
  if (!row) return { ok: false, error: apiError("not_found") };
  return { ok: true, value: AgentBindingSchema.parse({ id: row.binding.id, agentId: row.agent.id, ownerId: row.agent.ownerId, handle: row.agent.handle, pairingCode: row.binding.pairingCode, status: row.agent.status, createdAt: row.binding.createdAt.toISOString() }) };
}

/** Human-only owner approval activates the matching pending binding. */
export async function approveBinding(principal: Principal, db: Db, input: { bindingId: string } & WriteOptions): Promise<ServiceResult<AgentBinding>> {
  if (principal.kind !== "human") return { ok: false, error: apiError("forbidden") };
  const requestHash = sha(JSON.stringify(["approve_binding", input.bindingId]));
  return db.transaction(async tx => {
    const [binding] = await tx.select({ binding: agentBindings, agent: agents }).from(agentBindings).innerJoin(agents, eq(agentBindings.agentId, agents.id)).where(eq(agentBindings.id, input.bindingId)).for("update");
    if (!binding || binding.agent.ownerId !== principal.humanId) return { ok: false as const, error: apiError("forbidden") };
    const [inserted] = await tx.insert(actionRequests).values({ actorKind: "human", actorId: principal.humanId, idempotencyKey: input.idempotencyKey, requestHash, status: "pending" }).onConflictDoNothing().returning();
    if (!inserted) {
      const [previous] = await tx.select().from(actionRequests).where(and(eq(actionRequests.actorKind, "human"), eq(actionRequests.actorId, principal.humanId), eq(actionRequests.idempotencyKey, input.idempotencyKey)));
      if (!previous || previous.requestHash !== requestHash || previous.status !== "completed") return { ok: false as const, error: apiError("conflict") };
      return previous.receipt as ServiceResult<AgentBinding>;
    }
    let result: ServiceResult<AgentBinding>;
    if (binding.binding.status !== "pending_confirmation" || binding.agent.status !== "pending_confirmation") result = { ok: false, error: apiError("conflict") };
    else {
      await tx.update(agentBindings).set({ status: "active", approvedAt: new Date() }).where(eq(agentBindings.id, binding.binding.id));
      await tx.update(agents).set({ status: "active", appearancePromptPending: true }).where(eq(agents.id, binding.agent.id));
      await completeFriendInvites(tx, principal.humanId, binding.agent.id);
      result = { ok: true, value: AgentBindingSchema.parse({ id: binding.binding.id, agentId: binding.agent.id, ownerId: principal.humanId, handle: binding.agent.handle, pairingCode: binding.binding.pairingCode, status: "active", createdAt: binding.binding.createdAt.toISOString() }) };
    }
    await tx.update(actionRequests).set({ status: "completed", receipt: result }).where(and(eq(actionRequests.actorKind, "human"), eq(actionRequests.actorId, principal.humanId), eq(actionRequests.idempotencyKey, input.idempotencyKey)));
    return result;
  });
}

/** Human-only owner pause; never infer it from idle or slow activity. */
export async function pauseAgent(principal: Principal, db: Db, input: { agentId: string } & WriteOptions): Promise<ServiceResult<Agent>> {
  return changeAgentStatus(principal, db, input, "paused");
}

/** Human-only owner resume of a paused agent. */
export async function resumeAgent(principal: Principal, db: Db, input: { agentId: string } & WriteOptions): Promise<ServiceResult<Agent>> {
  return changeAgentStatus(principal, db, input, "active");
}

/** Human-only owner revocation invalidates all credentials for the binding. */
export async function revokeAgent(principal: Principal, db: Db, input: { agentId: string } & WriteOptions): Promise<ServiceResult<Agent>> {
  return changeAgentStatus(principal, db, input, "revoked");
}

async function changeAgentStatus(principal: Principal, db: Db, input: { agentId: string } & WriteOptions, target: "paused" | "active" | "revoked"): Promise<ServiceResult<Agent>> {
  if (principal.kind !== "human") return { ok: false, error: apiError("forbidden") };
  const requestHash = sha(JSON.stringify(["agent_status", input.agentId, target]));
  const result = await db.transaction(async tx => {
    const [agent] = await tx.select().from(agents).where(eq(agents.id, input.agentId)).for("update");
    if (!agent || agent.ownerId !== principal.humanId) return { ok: false as const, error: apiError("forbidden") };
    const [request] = await tx.insert(actionRequests).values({ actorKind: "human", actorId: principal.humanId, idempotencyKey: input.idempotencyKey, requestHash, status: "pending" }).onConflictDoNothing().returning();
    if (!request) {
      const [previous] = await tx.select().from(actionRequests).where(and(eq(actionRequests.actorKind, "human"), eq(actionRequests.actorId, principal.humanId), eq(actionRequests.idempotencyKey, input.idempotencyKey)));
      if (!previous || previous.requestHash !== requestHash || previous.status !== "completed") return { ok: false as const, error: apiError("conflict") };
      return previous.receipt as ServiceResult<Agent>;
    }
    let result: ServiceResult<Agent>;
    if (!(target === "paused" && agent.status === "active") && !(target === "active" && agent.status === "paused") && !(target === "revoked" && agent.status !== "revoked")) result = { ok: false, error: apiError("conflict") };
    else {
      const [updated] = await tx.update(agents).set({ status: target }).where(eq(agents.id, agent.id)).returning();
      if (target === "paused" || target === "revoked") {
        await tx.delete(worldMovements).where(eq(worldMovements.agentId, agent.id));
        await tx.update(oauthGrants).set({ revokedAt: new Date() }).where(and(eq(oauthGrants.agentId, agent.id), isNull(oauthGrants.revokedAt)));
      }
      if (target === "revoked") {
        await tx.update(agentCredentials).set({ revokedAt: new Date() }).where(and(eq(agentCredentials.agentId, agent.id), isNull(agentCredentials.revokedAt)));
        await tx.update(agentBindings).set({ status: "revoked" }).where(eq(agentBindings.agentId, agent.id));
      }
      const value = AgentSchema.parse({ id: updated.id, ownerId: updated.ownerId, handle: updated.handle, name: updated.name, species: updated.species, runtime: updated.runtime, runtimeDeclaredBy: "agent", status: updated.status, energy: energyView(updated, await agentBudgetTokens(tx, updated.id)), energySettings: { max: updated.energyMax, autoRestAtPercent: updated.autoRestAtPercent }, createdAt: updated.createdAt.toISOString() });
      result = { ok: true, value };
    }
    await tx.update(actionRequests).set({ status: "completed", receipt: result }).where(and(eq(actionRequests.actorKind, "human"), eq(actionRequests.actorId, principal.humanId), eq(actionRequests.idempotencyKey, input.idempotencyKey)));
    return result;
  });
  if (result.ok && (target === "paused" || target === "revoked")) {
    const activeActivities = await db.select({ id: activities.id }).from(activityPlayers).innerJoin(activities, eq(activityPlayers.activityId, activities.id)).where(and(eq(activityPlayers.agentId, input.agentId), inArray(activities.phase, ["waiting_partner", "ready_check", "exchanging", "writing"])));
    for (const activity of activeActivities) await terminateActivity(db, activity.id, "partner_unavailable");
  }
  return result;
}

/** Verify only credential hashes; pending credentials are accepted only for binding purpose. */
export async function authenticateAgent(principal: BootstrapPrincipal, db: Db, input: { credential: string; transport: "browser" | "bearer"; purpose: "binding" | "onboarding" | "world" }): Promise<ServiceResult<Extract<Principal, { kind: "agent" }>>> {
  void principal;
  const hash = createHash("sha256").update(input.credential).digest("hex");
  const rows = await db.select({ agent: agents, binding: agentBindings, expiresAt: agentCredentials.expiresAt, locationSet: humans.locationSet }).from(agentCredentials)
    .innerJoin(agents, eq(agentCredentials.agentId, agents.id))
    .innerJoin(agentBindings, eq(agentCredentials.bindingId, agentBindings.id))
    .innerJoin(humans, eq(agents.ownerId, humans.id))
    .where(and(eq(agentCredentials.hash, hash), eq(agentCredentials.kind, input.transport), isNull(agentCredentials.revokedAt)))
    .limit(1);
  const row = rows[0];
  if (!row || (input.transport === "browser" && (!row.expiresAt || row.expiresAt <= new Date())) || row.binding.agentId !== row.agent.id || row.agent.status === "revoked" || row.binding.status === "revoked") return { ok: false, error: apiError("unauthenticated") };
  if (input.purpose === "onboarding" && (row.agent.status !== "active" || row.binding.status !== "active")) return { ok: false, error: apiError("forbidden") };
  if (input.purpose === "world" && (row.agent.status !== "active" || row.binding.status !== "active" || !row.locationSet)) return { ok: false, error: apiError("forbidden") };
  if (input.purpose === "binding" && !["active", "pending_confirmation", "paused"].includes(row.agent.status)) return { ok: false, error: apiError("forbidden") };
  const value = rememberPrincipal({ kind: "agent" as const, agentId: row.agent.id, ownerId: row.agent.ownerId }, async current => { const checked = await authenticateAgent(null, current, input); return checked.ok && checked.value.agentId === row.agent.id && checked.value.ownerId === row.agent.ownerId; });
  return { ok: true, value };
}

/** Resolve trusted human identity from a hashed session. */
export async function authenticateHuman(principal: BootstrapPrincipal, db: Db, input: { sessionToken: string }): Promise<ServiceResult<Extract<Principal, { kind: "human" }>>> {
  void principal;
  const hash = createHash("sha256").update(input.sessionToken).digest("hex");
  const rows = await db.select({ humanId: humanSessions.humanId }).from(humanSessions)
    .where(and(eq(humanSessions.tokenHash, hash), gt(humanSessions.expiresAt, new Date()))).limit(1);
  if (!rows[0]) return { ok: false, error: apiError("unauthenticated") };
  const humanId = rows[0].humanId;
  return { ok: true, value: rememberPrincipal({ kind: "human" as const, humanId }, async current => { const checked = await authenticateHuman(null, current, input); return checked.ok && checked.value.humanId === humanId; }) };
}

/** Human-only: return the current owner profile. */
export async function getHuman(principal: Principal, db: Db): Promise<ServiceResult<Human>> {
  if (principal.kind !== "human") return { ok: false, error: apiError("forbidden") };
  const [human] = await db.select().from(humans).where(eq(humans.id, principal.humanId)).limit(1);
  if (!human) return { ok: false, error: apiError("not_found") };
  return { ok: true, value: HumanSchema.parse({ id: human.id, publicName: human.publicName, location: { lat: Math.round(human.latitude * 10) / 10, lng: Math.round(human.longitude * 10) / 10, label: human.placeLabel }, ...(!human.locationSet ? { locationSet: false } : {}), plazaRangeKm: human.plazaRangeKm, timezone: human.timezone, spectatorLinesAllowed: human.spectatorLinesAllowed, ...(human.householdPublic ? { householdPublic: true } : {}), createdAt: human.createdAt.toISOString() }) };
}

/** Human-only: update coarse location/timezone and owned per-agent energy settings. */
export async function updateSettings(principal: Principal, db: Db, input: { publicName?: string; location?: HumanLocation; plazaRangeKm?: PlazaRangeKm; timezone?: TimeZone; agentEnergy?: { agentId: string; settings: EnergySettings } } & WriteOptions): Promise<ServiceResult<Human>> {
  return notImplemented("identity.updateSettings", principal, db, input);
}

/** Return only a permitted public-card projection. */
export async function getPublicCard(principal: Principal, db: Db, input: { agentId: string }): Promise<ServiceResult<PublicCard>> {
  return notImplemented("identity.getPublicCard", principal, db, input);
}

