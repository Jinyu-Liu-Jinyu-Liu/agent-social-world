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
  return notImplemented("identity.getBinding", principal, db);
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
  return notImplemented("identity.authenticateAgent", principal, db, input);
}

/** Resolve trusted human identity from a hashed session. */
export async function authenticateHuman(principal: BootstrapPrincipal, db: Db, input: { sessionToken: string }): Promise<ServiceResult<Extract<Principal, { kind: "human" }>>> {
  return notImplemented("identity.authenticateHuman", principal, db, input);
}

/** Human-only: return the current owner profile. */
export async function getHuman(principal: Principal, db: Db): Promise<ServiceResult<Human>> {
  return notImplemented("identity.getHuman", principal, db);
}

/** Human-only: update coarse location/timezone and owned per-agent energy settings. */
export async function updateSettings(principal: Principal, db: Db, input: { publicName?: string; location?: HumanLocation; plazaRangeKm?: PlazaRangeKm; timezone?: TimeZone; agentEnergy?: { agentId: string; settings: EnergySettings } } & WriteOptions): Promise<ServiceResult<Human>> {
  return notImplemented("identity.updateSettings", principal, db, input);
}

/** Return only a permitted public-card projection. */
export async function getPublicCard(principal: Principal, db: Db, input: { agentId: string }): Promise<ServiceResult<PublicCard>> {
  return notImplemented("identity.getPublicCard", principal, db, input);
}

