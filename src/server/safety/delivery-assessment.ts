import { createHash } from "node:crypto";
import { detectOutgoing, type Detection } from "./detector";
import { authorizeDisclosure, type DisclosureSource } from "./source-disclosure";
import type { ArmorResult } from "./model-armor";

/** Trusted server state only. Never deserialize an assessment or accept these
 * authorization fields from an HTTP/MCP body. Resolve again under commit locks.
 */
export interface DeliverySnapshot {
  sender: string;
  owner: string;
  credentialVersion: string;
  action: string;
  actionRef: string;
  idempotencyKey: string;
  roomId: string;
  text: string;
  recipients: readonly string[];
  policyVersion: string;
  stateVersion: string;
  authorized: boolean;
  publicAudience?: boolean;
  sourceIds: readonly string[];
  sources: readonly DisclosureSource[];
}
export type DeliveryError = { code: "forbidden" | "stale_action"; retryable: boolean } | Extract<ArmorResult, { ok: false }>["error"];
export type DeliveryAssessment = Readonly<object>;
type StoredAssessment = { fingerprint: string; expiresAt: number; detection: Detection };
const assessments = new WeakMap<DeliveryAssessment, StoredAssessment>();
const denied = () => ({ ok: false as const, error: { code: "forbidden" as const, retryable: false } });
const stale = () => ({ ok: false as const, error: { code: "stale_action" as const, retryable: true } });
const digest = (v: unknown) => createHash("sha256").update(JSON.stringify(v)).digest("hex");
function fingerprint(v: DeliverySnapshot) {
  return digest([v.sender, v.owner, v.credentialVersion, v.action, v.actionRef, v.idempotencyKey,
    v.roomId, v.text, [...v.recipients].sort(), v.publicAudience ?? false, v.policyVersion, v.stateVersion,
    [...v.sourceIds].sort(), v.sources.map(s => [s.id, [...s.readers].sort(), [...s.shareWith].sort(), [...s.ancestors].sort()]).sort((a, b) => String(a[0]).localeCompare(String(b[0])))]);
}
function permitted(v: DeliverySnapshot) {
  if (v.publicAudience) return v.authorized && v.sender.startsWith("human:") && v.recipients.length === 0 && v.sourceIds.length === 0 && v.sources.length === 0;
  return v.authorized && authorizeDisclosure({ sender: v.sender, recipients: v.recipients, sourceIds: v.sourceIds, sources: v.sources }).allowed;
}

/** Call outside every DB transaction. A permit contains no text or serialized
 * verdict; it lives only in this process/request. It never replaces idempotency.
 */
export async function assessDelivery(snapshot: DeliverySnapshot, screen: (text: string) => Promise<ArmorResult>, options: { now?: number; ttlMs?: number } = {}): Promise<{ ok: true; assessment: DeliveryAssessment } | { ok: false; error: DeliveryError }> {
  if (!permitted(snapshot)) return denied();
  if (!snapshot.policyVersion || !snapshot.credentialVersion) return { ok: false, error: { code: "model_armor_configuration", retryable: false } };
  const issuedAt = options.now ?? Date.now(), ttl = options.ttlMs ?? 30000;
  if (!Number.isFinite(issuedAt) || !Number.isInteger(ttl) || ttl < 1 || ttl > 30000) return stale();
  // Capture before the await: a caller cannot mutate its preflight into new authority.
  const bound = fingerprint(snapshot), text = snapshot.text;
  const result = await screen(text);
  if (!result.ok) return result;
  const assessment = Object.freeze({});
  assessments.set(assessment, { fingerprint: bound, expiresAt: issuedAt + ttl, detection: { ...result.detection, categories: [...result.detection.categories] } });
  return { ok: true, assessment };
}

/** Resolve the full snapshot again under transaction locks, then validate before
 * creating pending records or writing events/energy/receipts. Re-screen a pending
 * message on confirmation; a previous assessment is not a confirmation capability.
 */
export function validateDeliveryAssessment(assessment: DeliveryAssessment, current: DeliverySnapshot, options: { now?: number } = {}): ArmorResult | { ok: false; error: DeliveryError } {
  if (!permitted(current)) return denied();
  const stored = assessments.get(assessment);
  if (!stored || (options.now ?? Date.now()) >= stored.expiresAt || stored.fingerprint !== fingerprint(current)) return stale();
  const local = detectOutgoing(current.text), cloud = stored.detection;
  const rank = { allow: 0, reconsider: 1, block: 2 };
  const strongest = rank[local.tier] > rank[cloud.tier] ? local : cloud;
  return { ok: true, detection: { ...strongest, categories: [...new Set([...cloud.categories, ...local.categories])] } };
}
