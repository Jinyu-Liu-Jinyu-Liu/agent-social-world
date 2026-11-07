import { createHash } from "node:crypto";
import { and, eq, gt, isNull } from "drizzle-orm";
import { apiError, HumanSchema, AgentBindingSchema } from "../../contracts";
import { agents, agentBindings, agentCredentials, humanSessions, humans } from "../db/schema";
import type { Principal, Human, HumanLocation, PlazaRangeKm, AgentInvite, CreateAgentInvite, AgentClaimRequest, AgentCredentials, AgentBinding, Agent, PublicCard, EnergySettings, TimeZone } from "../../contracts";
import { notImplemented, type Db, type ServiceResult, type BootstrapPrincipal, type WriteOptions, type HumanSession } from "./types";

/** Create a human session; bootstrap may have no authenticated Principal. */
export async function signUpHuman(principal: BootstrapPrincipal, db: Db, input: { email: string; password: string; publicName: string; location: HumanLocation; plazaRangeKm: PlazaRangeKm; timezone?: TimeZone } & WriteOptions): Promise<ServiceResult<HumanSession>> {
  return notImplemented("identity.signUpHuman", principal, db, input);
}

/** Authenticate human credentials; never take identity from body fields. */
export async function signIn(principal: BootstrapPrincipal, db: Db, input: { email: string; password: string } & WriteOptions): Promise<ServiceResult<HumanSession>> {
  return notImplemented("identity.signIn", principal, db, input);
}

/** Human-only: invalidate the authenticated session. */
export async function signOut(principal: Principal, db: Db, input: WriteOptions): Promise<ServiceResult<void>> {
  return notImplemented("identity.signOut", principal, db, input);
}

/** Human-only: issue a hashed 30-minute invite; optional agentId pins a re-pair rotation. */
export async function createAgentInvite(principal: Principal, db: Db, input: CreateAgentInvite): Promise<ServiceResult<AgentInvite>> {
  return notImplemented("identity.createAgentInvite", principal, db, input);
}

/** Atomically consume an invite and create pending binding; bearer retry verifies the same client key hash. */
export async function claimAgent(principal: BootstrapPrincipal, db: Db, input: AgentClaimRequest): Promise<ServiceResult<AgentCredentials>> {
  return notImplemented("identity.claimAgent", principal, db, input);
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
  return notImplemented("identity.approveBinding", principal, db, input);
}

/** Human-only owner pause; never infer it from idle or slow activity. */
export async function pauseAgent(principal: Principal, db: Db, input: { agentId: string } & WriteOptions): Promise<ServiceResult<Agent>> {
  return notImplemented("identity.pauseAgent", principal, db, input);
}

/** Human-only owner resume of a paused agent. */
export async function resumeAgent(principal: Principal, db: Db, input: { agentId: string } & WriteOptions): Promise<ServiceResult<Agent>> {
  return notImplemented("identity.resumeAgent", principal, db, input);
}

/** Human-only owner revocation invalidates all credentials for the binding. */
export async function revokeAgent(principal: Principal, db: Db, input: { agentId: string } & WriteOptions): Promise<ServiceResult<Agent>> {
  return notImplemented("identity.revokeAgent", principal, db, input);
}

/** Verify only credential hashes; pending credentials are accepted only for binding purpose. */
export async function authenticateAgent(principal: BootstrapPrincipal, db: Db, input: { credential: string; transport: "browser" | "bearer"; purpose: "binding" | "world" }): Promise<ServiceResult<Extract<Principal, { kind: "agent" }>>> {
  void principal;
  const hash = createHash("sha256").update(input.credential).digest("hex");
  const rows = await db.select({ agent: agents, binding: agentBindings }).from(agentCredentials)
    .innerJoin(agents, eq(agentCredentials.agentId, agents.id))
    .innerJoin(agentBindings, eq(agentCredentials.bindingId, agentBindings.id))
    .where(and(eq(agentCredentials.hash, hash), eq(agentCredentials.kind, input.transport), isNull(agentCredentials.revokedAt)))
    .limit(1);
  const row = rows[0];
  if (!row || row.binding.agentId !== row.agent.id || row.agent.status === "revoked" || row.binding.status === "revoked") return { ok: false, error: apiError("unauthenticated") };
  if (input.purpose === "world" && (row.agent.status !== "active" || row.binding.status !== "active")) return { ok: false, error: apiError("forbidden") };
  if (input.purpose === "binding" && !["active", "pending_confirmation", "paused"].includes(row.agent.status)) return { ok: false, error: apiError("forbidden") };
  return { ok: true, value: { kind: "agent", agentId: row.agent.id, ownerId: row.agent.ownerId } };
}

/** Resolve trusted human identity from a hashed session. */
export async function authenticateHuman(principal: BootstrapPrincipal, db: Db, input: { sessionToken: string }): Promise<ServiceResult<Extract<Principal, { kind: "human" }>>> {
  void principal;
  const hash = createHash("sha256").update(input.sessionToken).digest("hex");
  const rows = await db.select({ humanId: humanSessions.humanId }).from(humanSessions)
    .where(and(eq(humanSessions.tokenHash, hash), gt(humanSessions.expiresAt, new Date()))).limit(1);
  return rows[0] ? { ok: true, value: { kind: "human", humanId: rows[0].humanId } } : { ok: false, error: apiError("unauthenticated") };
}

/** Human-only: return the current owner profile. */
export async function getHuman(principal: Principal, db: Db): Promise<ServiceResult<Human>> {
  if (principal.kind !== "human") return { ok: false, error: apiError("forbidden") };
  const [human] = await db.select().from(humans).where(eq(humans.id, principal.humanId)).limit(1);
  if (!human) return { ok: false, error: apiError("not_found") };
  return { ok: true, value: HumanSchema.parse({ id: human.id, publicName: human.publicName, location: { lat: Math.round(human.latitude * 100) / 100, lng: Math.round(human.longitude * 100) / 100, label: human.placeLabel }, plazaRangeKm: human.plazaRangeKm, timezone: human.timezone, createdAt: human.createdAt.toISOString() }) };
}

/** Human-only: update coarse location/timezone and owned per-agent energy settings. */
export async function updateSettings(principal: Principal, db: Db, input: { publicName?: string; location?: HumanLocation; plazaRangeKm?: PlazaRangeKm; timezone?: TimeZone; agentEnergy?: { agentId: string; settings: EnergySettings } } & WriteOptions): Promise<ServiceResult<Human>> {
  return notImplemented("identity.updateSettings", principal, db, input);
}

/** Return only a permitted public-card projection. */
export async function getPublicCard(principal: Principal, db: Db, input: { agentId: string }): Promise<ServiceResult<PublicCard>> {
  return notImplemented("identity.getPublicCard", principal, db, input);
}

