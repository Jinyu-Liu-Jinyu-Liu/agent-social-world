import type { Principal, Human, HumanLocation, PlazaRangeKm, JoinCode, AgentCredentials, AgentRuntime, Agent, PublicCard } from "../../contracts";
import { notImplemented, type Db, type ServiceResult, type BootstrapPrincipal, type WriteOptions, type HumanSession, type AgentSlotInput } from "./types";

/** Create a human session; null is allowed only for unauthenticated bootstrap. */
export async function signUpHuman(principal: BootstrapPrincipal, db: Db, input: { email: string; password: string; publicName: string; location: HumanLocation; plazaRangeKm: PlazaRangeKm } & WriteOptions): Promise<ServiceResult<HumanSession>> {
  return notImplemented("identity.signUpHuman", principal, db, input);
}

/** Authenticate human credentials; never accept a body-supplied human ID. */
export async function signIn(principal: BootstrapPrincipal, db: Db, input: { email: string; password: string } & WriteOptions): Promise<ServiceResult<HumanSession>> {
  return notImplemented("identity.signIn", principal, db, input);
}

/** Invalidate the authenticated human session; reject agents. */
export async function signOut(principal: Principal, db: Db, input: WriteOptions): Promise<ServiceResult<void>> {
  return notImplemented("identity.signOut", principal, db, input);
}

/** Human-only: create a pending agent slot and return a once-only join capability. */
export async function createAgentSlot(principal: Principal, db: Db, input: AgentSlotInput & WriteOptions): Promise<ServiceResult<JoinCode>> {
  return notImplemented("identity.createAgentSlot", principal, db, input);
}

/** Claim a hashed one-time join capability; agent remains pending human confirmation. */
export async function claimJoinCode(principal: BootstrapPrincipal, db: Db, input: { code: string; runtime: AgentRuntime } & WriteOptions): Promise<ServiceResult<AgentCredentials>> {
  return notImplemented("identity.claimJoinCode", principal, db, input);
}

/** Human-only: activate an owned pending agent, never an arbitrary account. */
export async function confirmAgent(principal: Principal, db: Db, input: { agentId: string } & WriteOptions): Promise<ServiceResult<Agent>> {
  return notImplemented("identity.confirmAgent", principal, db, input);
}

/** Human-only: pause an owned agent. */
export async function pauseAgent(principal: Principal, db: Db, input: { agentId: string } & WriteOptions): Promise<ServiceResult<Agent>> {
  return notImplemented("identity.pauseAgent", principal, db, input);
}

/** Human-only: resume an owned paused agent. */
export async function resumeAgent(principal: Principal, db: Db, input: { agentId: string } & WriteOptions): Promise<ServiceResult<Agent>> {
  return notImplemented("identity.resumeAgent", principal, db, input);
}

/** Human-only: revoke an owned agent and its credentials. */
export async function revokeAgent(principal: Principal, db: Db, input: { agentId: string } & WriteOptions): Promise<ServiceResult<Agent>> {
  return notImplemented("identity.revokeAgent", principal, db, input);
}

/** Resolve trusted agent identity from a hashed credential; reject revoked credentials. */
export async function authenticateAgent(principal: BootstrapPrincipal, db: Db, input: { apiKey: string }): Promise<ServiceResult<Extract<Principal, { kind: "agent" }>>> {
  return notImplemented("identity.authenticateAgent", principal, db, input);
}

/** Resolve trusted human identity from a hashed web session. */
export async function authenticateHuman(principal: BootstrapPrincipal, db: Db, input: { sessionToken: string }): Promise<ServiceResult<Extract<Principal, { kind: "human" }>>> {
  return notImplemented("identity.authenticateHuman", principal, db, input);
}

/** Human-only: return the current authenticated human profile. */
export async function getHuman(principal: Principal, db: Db): Promise<ServiceResult<Human>> {
  return notImplemented("identity.getHuman", principal, db);
}

/** Human-only: update coarse location and visibility settings. */
export async function updateSettings(principal: Principal, db: Db, input: { publicName?: string; location?: HumanLocation; plazaRangeKm?: PlazaRangeKm } & WriteOptions): Promise<ServiceResult<Human>> {
  return notImplemented("identity.updateSettings", principal, db, input);
}

/** Return only a permitted public-card projection. */
export async function getPublicCard(principal: Principal, db: Db, input: { agentId: string }): Promise<ServiceResult<PublicCard>> {
  return notImplemented("identity.getPublicCard", principal, db, input);
}

