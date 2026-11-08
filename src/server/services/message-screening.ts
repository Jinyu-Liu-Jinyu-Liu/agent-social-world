import { containsMeetingContact } from "./meeting-contact";
import { disclosureGuard } from "./owner-disclosure";
import { PgTransaction } from "drizzle-orm/pg-core";
import { detectOutgoing, POLICY_VERSION } from "../safety/detector";
import { AsyncLocalStorage } from "node:async_hooks";
import { createHash } from "node:crypto";
import { and, eq, inArray, isNull, is } from "drizzle-orm";
import { apiError, type ApiError, type Principal } from "../../contracts";
import { agentBindings, agentCredentials, agents, chatMutes, humanSessions, oauthGrants, roomMembers, rooms } from "../db/schema";
import { assessDelivery, validateDeliveryAssessment, type DeliveryAssessment, type DeliveryError, type DeliverySnapshot } from "../safety/delivery-assessment";
import { resolveMessageSources } from "./message-sources";
import { revalidatePrincipal } from "./principal-proof";
import { isBlocked } from "./safety";
import { screeningPolicyVersion, screenOutgoing } from "./model-armor-runtime";
import type { Db } from "./types";
type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];
type Scope = { principal: Principal; parentVersion: string; startedAt: number; assessment?: DeliveryAssessment };
const scopes = new AsyncLocalStorage<Scope>();
const digest = (v: unknown) => createHash("sha256").update(JSON.stringify(v)).digest("hex");
const preflights = new WeakMap<Error, DeliverySnapshot>();
class ScreeningRequired extends Error { constructor(snapshot: DeliverySnapshot) { super("screening_required"); preflights.set(this, snapshot); } }
type ScreeningError = DeliveryError | { code: "relay_blocked" | "relay_reconsider"; retryable: false };
class ScreeningRejected extends Error { constructor(readonly error: ScreeningError) { super("screening_rejected"); } }
function publicError(error: ScreeningError): ApiError { return apiError(error.code === "stale_action" ? "stale_version" : error.code); }
/** Only the outermost service wrapper catches the barrier. A nested relay must
 * unwind the enclosing world transaction before any network request starts.
 */
export const isScreeningEnabled = () => process.env.MODEL_ARMOR_ENABLED === "1";
export async function withMessageScreening<T>(principal: Principal, db: Db, operation: () => Promise<T>, fail: (error: ApiError) => T): Promise<T> {
  if (!isScreeningEnabled() || scopes.getStore()) return operation();
  if (is(db, PgTransaction)) return fail(apiError("model_armor_configuration"));
  const root: Scope = { principal, parentVersion: "", startedAt: Date.now() };
  try {
    try { return await scopes.run(root, operation); }
    catch (error) {
      if (!(error instanceof ScreeningRequired)) throw error;
      const snapshot = preflights.get(error)!; preflights.delete(error);
      const result = await assessDelivery(snapshot, screenOutgoing);
      if (!result.ok) return fail(publicError(result.error));
      return await scopes.run({ ...root, assessment: result.assessment }, operation);
    }
  } catch (error) {
    if (error instanceof ScreeningRejected) return fail(publicError(error.error));
    if (error instanceof ScreeningRequired) return fail(apiError("stale_version"));
    throw error;
  }
}
export function bindActionOffer(value: unknown) { const scope = scopes.getStore(); if (scope) scope.parentVersion = digest(value); }
/** Deterministic only for preflight-created rooms; same request can rerun without
 * creating a different resource after its first transaction has rolled back.
 */
export function screeningRoomId(sender: string, recipient: string, key: string) { return `room_${digest([sender, recipient, key])}`; }
export function screeningTimestamp() { return new Date(scopes.getStore()?.startedAt ?? Date.now()); }
export function currentScreeningPolicy() { if (!isScreeningEnabled()) return POLICY_VERSION; const policy = screeningPolicyVersion(); if (policy === "unconfigured") throw new ScreeningRejected({ code: "model_armor_configuration", retryable: false }); return policy; }

export async function screenAtBarrier(tx: Tx, principal: Principal, input: { action: string; key: string; roomId: string; text: string; recipients: readonly string[]; context?: unknown; sourceRefs?: readonly string[] }) {
  const deterministic = detectOutgoing(input.text);
  if (deterministic.tier === "block") return deterministic;
  const [meeting] = await tx.select({ kind: rooms.kind }).from(rooms).where(eq(rooms.id, input.roomId));
  if (meeting?.kind === "group4" && containsMeetingContact(input.text)) return { tier: "reconsider" as const, categories: deterministic.categories, reasonCode: "meeting_contact" };
  if (principal.kind === "agent") {
    const members = await tx.select().from(roomMembers).where(and(eq(roomMembers.roomId, input.roomId), eq(roomMembers.kind, "agent"), isNull(roomMembers.leftAt)));
    const recipients = [...new Set([...input.recipients.filter(id => id.startsWith("agent:")).map(id => id.slice(6)), ...members.map(member => member.memberId)].filter(id => id !== principal.agentId))];
    const participants = [principal.agentId, ...recipients];
    if (participants.length > 1) {
      const [muted] = await tx.select({ agentId: chatMutes.agentId }).from(chatMutes).where(and(inArray(chatMutes.agentId, participants), inArray(chatMutes.targetId, participants))).limit(1);
      if (muted) return { tier: "block" as const, categories: [], reasonCode: "muted" };
    }
    const ownOnly = !recipients.length && input.recipients.length > 0 && input.recipients.every(id => id === `human:${principal.ownerId}`);
    if (!ownOnly && await disclosureGuard(tx, principal.agentId, input.text, input.roomId, recipients)) return { tier: "reconsider" as const, categories: [], reasonCode: "owner_disclosure" };
  }
  if (!isScreeningEnabled()) return deterministic;
  const scope = scopes.getStore();
  if (!scope) throw new ScreeningRejected({ code: "model_armor_configuration", retryable: false });
  const actor = scope.principal;
  let authorized = actor.kind === principal.kind && (actor.kind === "agent" && principal.kind === "agent" ? actor.agentId === principal.agentId && actor.ownerId === principal.ownerId : actor.kind === "human" && principal.kind === "human" && actor.humanId === principal.humanId);

  const sender = actor.kind === "agent" ? `agent:${actor.agentId}` : `human:${actor.humanId}`;
  const [room] = await tx.select().from(rooms).where(eq(rooms.id, input.roomId));
  const members = room ? await tx.select().from(roomMembers).where(and(eq(roomMembers.roomId, room.id), isNull(roomMembers.leftAt))).orderBy(roomMembers.kind, roomMembers.memberId).for("share") : [];
  const recipients = [...new Set([...input.recipients, ...members.map(m => `${m.kind}:${m.memberId}`)])].filter(id => id !== sender).sort();
  const recipientAgents = recipients.filter(id => id.startsWith("agent:")).map(id => id.slice(6));
  const targets = recipientAgents.length ? await tx.select({ id: agents.id, owner: agents.ownerId, status: agents.status }).from(agents).where(inArray(agents.id, recipientAgents)).orderBy(agents.id).for("share") : [];
  if (targets.length !== recipientAgents.length || targets.some(row => row.status !== "active")) authorized = false;
  if (actor.kind === "agent") for (const target of recipientAgents) if (target !== actor.agentId && await isBlocked(tx, actor.agentId, target)) authorized = false;
  const agentId = actor.kind === "agent" ? actor.agentId : undefined;
  const bindings = agentId ? await tx.select().from(agentBindings).where(eq(agentBindings.agentId, agentId)).orderBy(agentBindings.id).for("share") : [];
  const credentials = agentId ? await tx.select({ id: agentCredentials.id, hash: agentCredentials.hash, bindingId: agentCredentials.bindingId, revokedAt: agentCredentials.revokedAt, expiresAt: agentCredentials.expiresAt }).from(agentCredentials).where(eq(agentCredentials.agentId, agentId)).orderBy(agentCredentials.id).for("share") : [];
  const grants = agentId ? await tx.select().from(oauthGrants).where(eq(oauthGrants.agentId, agentId)).orderBy(oauthGrants.id).for("share") : [];
  const sessions = actor.kind === "human" ? await tx.select().from(humanSessions).where(eq(humanSessions.humanId, actor.humanId)).orderBy(humanSessions.tokenHash).for("share") : [];
  authorized &&= await revalidatePrincipal(actor, tx as unknown as Db);
  if (!authorized) throw new ScreeningRejected({ code: "forbidden", retryable: false });
  // A human-only room with no other recipient is an own-view write, not a relay.
  if (!recipients.length && actor.kind === "human") return detectOutgoing(input.text);
  const sources = await resolveMessageSources(tx, actor, input.text, input.sourceRefs);
  const snapshot: DeliverySnapshot = { sender, owner: `human:${actor.kind === "agent" ? actor.ownerId : actor.humanId}`, credentialVersion: digest([bindings, credentials, grants, sessions]), action: input.action, actionRef: scope.parentVersion, idempotencyKey: input.key, roomId: input.roomId, text: input.text, recipients, policyVersion: screeningPolicyVersion(), stateVersion: digest([room, members, targets, input.context]), authorized, ...sources };
  if (!authorized) throw new ScreeningRejected({ code: "forbidden", retryable: false });
  if (!scope.assessment) throw new ScreeningRequired(snapshot);
  const checked = validateDeliveryAssessment(scope.assessment, snapshot);
  if (!checked.ok) throw new ScreeningRejected(checked.error);
  return checked.detection;
}

/** Public owner-authored text has no enumerable recipient list. The caller locks
 * and binds its owned resource before this barrier; authentication is rechecked
 * under the same transaction both before and after the cloud request. */
export async function screenPublicAtBarrier(tx: Tx, principal: Principal, input: { action: string; key: string; text: string; context: unknown }) {
  if (!isScreeningEnabled()) return detectOutgoing(input.text);
  const scope = scopes.getStore();
  if (!scope || principal.kind !== "human" || scope.principal.kind !== "human" || principal.humanId !== scope.principal.humanId) throw new ScreeningRejected({ code: "forbidden", retryable: false });
  const sessions = await tx.select().from(humanSessions).where(eq(humanSessions.humanId, principal.humanId)).orderBy(humanSessions.tokenHash).for("share");
  const authorized = await revalidatePrincipal(scope.principal, tx as unknown as Db);
  if (!authorized) throw new ScreeningRejected({ code: "forbidden", retryable: false });
  const snapshot: DeliverySnapshot = { sender: `human:${principal.humanId}`, owner: `human:${principal.humanId}`, credentialVersion: digest(sessions), action: input.action, actionRef: "", idempotencyKey: input.key, roomId: "public", text: input.text, recipients: [], publicAudience: true, policyVersion: currentScreeningPolicy(), stateVersion: digest(input.context), authorized, sourceIds: [], sources: [] };
  if (!scope.assessment) throw new ScreeningRequired(snapshot);
  const checked = validateDeliveryAssessment(scope.assessment, snapshot);
  if (!checked.ok) throw new ScreeningRejected(checked.error);
  if (checked.detection.tier !== "allow") throw new ScreeningRejected({ code: checked.detection.tier === "block" ? "relay_blocked" : "relay_reconsider", retryable: false });
  return checked.detection;
}
/** Signup has no owner session yet; OAuth onboarding rechecks its pending token
 * in the write transaction. Never pass a password or credential as text. */
export async function screenPublicBootstrap(text: string): Promise<ApiError | undefined> {
  if (!isScreeningEnabled()) return undefined;
  const policy = screeningPolicyVersion();
  if (policy === "unconfigured") return apiError("model_armor_configuration");
  const result = await screenOutgoing(text);
  if (!result.ok) return publicError(result.error);
  if (screeningPolicyVersion() !== policy || !isScreeningEnabled()) return apiError("stale_version");
  return result.detection.tier === "allow" ? undefined : apiError(result.detection.tier === "block" ? "relay_blocked" : "relay_reconsider");
}
