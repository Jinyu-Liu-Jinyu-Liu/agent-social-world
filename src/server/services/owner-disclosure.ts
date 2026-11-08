import { createHash } from "node:crypto";
import { and, eq, gt, inArray, isNull, isNotNull } from "drizzle-orm";
import catalog from "../../content/profile/questionnaire.json";
import { apiError, CityLocationSchema, DisclosureConfirmSchema, DisclosureFieldsSchema, DisclosureProposalSchema, PublicCardSchema, type DisclosureFields, type DisclosureProjection, type DisclosureView, type Principal, type PublicCard } from "../../contracts";
import { actionRequests, agents, humans, ownerDisclosures, pendingMessages, publicCards, roomMembers, rooms } from "../db/schema";
import { canVisit } from "./visits";
import { detectOutgoing } from "../safety/detector";
import { cardTextAllowed, publicCardText } from "./cards";
import { screenPublicAtBarrier, withMessageScreening } from "./message-screening";
import type { Db, ServiceResult } from "./types";

type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];
type Executor = Db | Tx;
const WEEK = 7 * 24 * 60 * 60 * 1000;
export function disclosureView(row?: typeof ownerDisclosures.$inferSelect): DisclosureView {
  return { version: row?.version ?? 0, confirmedAt: row?.confirmedAt?.toISOString() ?? null, fields: DisclosureFieldsSchema.parse(row?.fields ?? {}), proposal: row?.proposal ? DisclosureProposalSchema.parse(row.proposal) : null, ...(row?.cityProposal ? { cityProposal: CityLocationSchema.parse(row.cityProposal) } : {}) };
}
export function canPropose(row: typeof ownerDisclosures.$inferSelect | null | undefined, now = new Date()) {
  return !row?.proposal && (!row?.lastProposedAt || now.getTime() - row.lastProposedAt.getTime() >= WEEK);
}
export async function mayPropose(db: Executor, agentId: string, now = new Date()) {
  const [row] = await db.select().from(ownerDisclosures).where(eq(ownerDisclosures.agentId, agentId));
  return canPropose(row, now);
}
/** Caller holds the agent row lock and owns the action receipt. */
export async function proposeDisclosure(tx: Tx, agentId: string, input: unknown): Promise<boolean> {
  const parsed = DisclosureProposalSchema.safeParse(input);
  if (!parsed.success || !await mayPropose(tx, agentId)) return false;
  await tx.insert(ownerDisclosures).values({ agentId, proposal: parsed.data, lastProposedAt: new Date() }).onConflictDoUpdate({ target: ownerDisclosures.agentId, set: { proposal: parsed.data, lastProposedAt: new Date() } });
  return true;
}
function label(id: string, value: string) {
  const field = catalog.fields.find(item => item.id === id);
  const options = field ? [...("values" in field && field.values ? field.values : []), ...("groups" in field && field.groups ? field.groups.flatMap(group => group.values) : [])] : [];
  return options.find(option => option.id === value)?.label ?? value;
}
export function projectDisclosure(fields: DisclosureFields, audience: "card" | "visit"): DisclosureProjection {
  return Object.fromEntries(Object.entries(fields).filter(([, item]) => !item.preferNotToSay && (item.level === "card" || (audience === "visit" && item.level === "visit")) && item.value.length).map(([id, item]) => [id, item.value.map(value => label(id, value))]));
}
/** Exact values are compared case-insensitively in both catalog id and display form. */
export function containsUndisclosed(fields: DisclosureFields, text: string, audience: "card" | "visit") {
  const normalized = text.normalize("NFKC").toLocaleLowerCase();
  return Object.entries(fields).some(([id, item]) => !item.preferNotToSay && item.level !== "off" && item.level !== "card" && !(audience === "visit" && item.level === "visit") && item.value.some(value => [value, label(id, value)].some(needle => normalized.includes(needle.normalize("NFKC").toLocaleLowerCase()))));
}
/** Guests must still be in an approved, open visit room and remain eligible friends. */
export async function visitHost(db: Executor, guestId: string, roomId?: string): Promise<string | undefined> {
  const now = new Date();
  const guest = await db.select({ room: rooms, member: roomMembers }).from(roomMembers).innerJoin(rooms, eq(roomMembers.roomId, rooms.id)).where(and(eq(roomMembers.kind, "agent"), eq(roomMembers.memberId, guestId), eq(roomMembers.role, "guest"), isNull(roomMembers.leftAt), eq(rooms.kind, "home_visit"), isNull(rooms.closedAt), gt(rooms.createdAt, new Date(now.getTime() - 30 * 60_000)), ...(roomId ? [eq(rooms.id, roomId)] : [])));
  for (const item of guest) {
    const [host] = await db.select().from(roomMembers).where(and(eq(roomMembers.roomId, item.room.id), eq(roomMembers.kind, "agent"), eq(roomMembers.role, "host"), isNull(roomMembers.leftAt)));
    if (!host) continue;
    const [hostAgent] = await db.select().from(agents).where(and(eq(agents.id, host.memberId), eq(agents.status, "active")));
    const [owner] = hostAgent ? await db.select().from(roomMembers).where(and(eq(roomMembers.roomId, item.room.id), eq(roomMembers.kind, "human"), eq(roomMembers.role, "host"), eq(roomMembers.memberId, hostAgent.ownerId), isNull(roomMembers.leftAt))) : [];
    if (owner && await canVisit(db, host.memberId, guestId)) return host.memberId;
  }
}
export async function visitProjection(db: Executor, guestId: string) {
  const hostAgentId = await visitHost(db, guestId);
  if (!hostAgentId) return undefined;
  const [row] = await db.select().from(ownerDisclosures).where(eq(ownerDisclosures.agentId, hostAgentId));
  return row?.confirmedAt ? { hostAgentId, fields: projectDisclosure(DisclosureFieldsSchema.parse(row.fields), "visit") } : undefined;
}
export async function disclosureGuard(db: Executor, senderId: string, text: string, roomId: string, recipients: readonly string[]) {
  // A visitor may repeat information learned in a former visit, so protect both
  // their own owner and every host whose visit they joined, even after it closes.
  const visits = await db.select({ id: rooms.id }).from(roomMembers).innerJoin(rooms, eq(roomMembers.roomId, rooms.id)).where(and(eq(roomMembers.kind, "agent"), eq(roomMembers.memberId, senderId), eq(roomMembers.role, "guest"), eq(rooms.kind, "home_visit")));
  const hosts = visits.length ? await db.select({ id: roomMembers.memberId }).from(roomMembers).where(and(inArray(roomMembers.roomId, visits.map(visit => visit.id)), eq(roomMembers.kind, "agent"), eq(roomMembers.role, "host"))) : [];
  const subjects = [...new Set([senderId, ...hosts.map(host => host.id)])];
  const rows = await db.select().from(ownerDisclosures).where(and(inArray(ownerDisclosures.agentId, subjects), isNotNull(ownerDisclosures.confirmedAt)));
  const entitledHosts = recipients.length ? await Promise.all(recipients.map(id => visitHost(db, id, roomId))) : [];
  return rows.some(row => containsUndisclosed(DisclosureFieldsSchema.parse(row.fields), text, entitledHosts.length && entitledHosts.every(host => host === row.agentId) ? "visit" : "card"));
}
/** Replace legacy overlapping fields on every read, so older card APIs cannot bypass consent. */
export function projectPublicCard(card: PublicCard, fields: DisclosureFields): PublicCard {
  const visible = projectDisclosure(fields, "card");
  const safe = (text: string) => containsUndisclosed(fields, text, "card") ? "" : text;
  return { ...card, ownerPublicName: visible.nickname?.[0] ?? "A person", languages: visible.languages?.length ? visible.languages : ["Not shared"], interests: visible.interests ?? [], bio: safe(card.bio), lookingFor: safe(card.lookingFor) };
}
async function confirmDisclosureAttempt(principal: Principal, db: Db, agentId: string, input: unknown, key: string): Promise<ServiceResult<{ ok: true }>> {
  if (principal.kind !== "human") return { ok: false, error: apiError("forbidden") };
  const parsed = DisclosureConfirmSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: apiError("invalid_action") };
  const hash = createHash("sha256").update(JSON.stringify([agentId, parsed.data])).digest("hex");
  return db.transaction(async tx => {
    const [agent] = await tx.select().from(agents).where(and(eq(agents.id, agentId), eq(agents.ownerId, principal.humanId), eq(agents.status, "active"))).for("update");
    if (!agent) return { ok: false, error: apiError("forbidden") };
    const [existing] = await tx.select().from(actionRequests).where(and(eq(actionRequests.actorKind, "human"), eq(actionRequests.actorId, principal.humanId), eq(actionRequests.idempotencyKey, key)));
    if (existing) return existing.requestHash === hash && existing.status === "completed" ? existing.receipt as ServiceResult<{ ok: true }> : { ok: false, error: apiError("conflict") };
    const [row] = await tx.select().from(ownerDisclosures).where(eq(ownerDisclosures.agentId, agentId));
    if ((row?.version ?? 0) !== parsed.data.expectedVersion) return { ok: false, error: apiError("stale_version") };
    const [cardRow] = await tx.select().from(publicCards).where(eq(publicCards.agentId, agentId));
    const card = PublicCardSchema.safeParse(cardRow?.fields);
    const [human] = await tx.select().from(humans).where(eq(humans.id, principal.humanId));
    // Dynamic choices are inherited from existing owner-provided data, never free text supplied by an agent.
    const source: Record<string, string[]> = { nickname: card.success ? [card.data.ownerPublicName] : [], city: human?.locationSet ? [human.placeLabel] : [], languages: card.success ? card.data.languages : [] };
    for (const id of Object.keys(source)) if (parsed.data.fields[id]?.value.some(value => !source[id].includes(value) && !(row && DisclosureFieldsSchema.parse(row.fields)[id]?.value.includes(value)))) return { ok: false, error: apiError("invalid_action") };
    for (const id of Object.keys(source)) if (parsed.data.fields[id]?.value.some(value => detectOutgoing(value).tier !== "allow")) return { ok: false, error: apiError("relay_blocked") };
    let nextCard: PublicCard | undefined;
    if (parsed.data.cardText) {
      if (!card.success || !cardRow || card.data.status !== "approved" || cardRow.version !== parsed.data.cardText.expectedVersion) return { ok: false, error: apiError("stale_version") };
      nextCard = { ...card.data, bio: parsed.data.cardText.bio, lookingFor: parsed.data.cardText.lookingFor, version: card.data.version + 1 };
      const projected = projectPublicCard(nextCard, parsed.data.fields);
      if (!cardTextAllowed(projected)) return { ok: false, error: apiError("relay_blocked") };
      const verdict = await screenPublicAtBarrier(tx, principal, { action: "confirm_disclosure_card", key, text: publicCardText(projected), context: { agentId, version: cardRow.version, fields: parsed.data.fields, card: projected } });
      if (verdict.tier !== "allow") return { ok: false, error: apiError(verdict.tier === "block" ? "relay_blocked" : "relay_reconsider") };
    }
    const [reserved] = await tx.insert(actionRequests).values({ actorKind: "human", actorId: principal.humanId, idempotencyKey: key, requestHash: hash, status: "pending" }).onConflictDoNothing().returning();
    if (!reserved) {
      const [prior] = await tx.select().from(actionRequests).where(and(eq(actionRequests.actorKind, "human"), eq(actionRequests.actorId, principal.humanId), eq(actionRequests.idempotencyKey, key)));
      return prior?.requestHash === hash && prior.status === "completed" ? prior.receipt as ServiceResult<{ ok: true }> : { ok: false, error: apiError("conflict") };
    }
    await tx.update(pendingMessages).set({ status: "cancelled" }).where(and(eq(pendingMessages.sender, agentId), eq(pendingMessages.status, "pending")));
    if (nextCard) await tx.update(publicCards).set({ version: nextCard.version, fields: nextCard }).where(eq(publicCards.agentId, agentId));
    const now = new Date();
    await tx.insert(ownerDisclosures).values({ agentId, version: 1, fields: parsed.data.fields, confirmedAt: now }).onConflictDoUpdate({ target: ownerDisclosures.agentId, set: { version: (row?.version ?? 0) + 1, fields: parsed.data.fields, proposal: null, confirmedAt: now } });
    const result = { ok: true as const, value: { ok: true as const } };
    await tx.update(actionRequests).set({ status: "completed", receipt: result }).where(and(eq(actionRequests.actorKind, "human"), eq(actionRequests.actorId, principal.humanId), eq(actionRequests.idempotencyKey, key)));
    return result;
  });
}

export async function confirmDisclosure(principal: Principal, db: Db, agentId: string, input: unknown, key: string): Promise<ServiceResult<{ ok: true }>> {
  return withMessageScreening(principal, db, () => confirmDisclosureAttempt(principal, db, agentId, input, key), error => ({ ok: false, error }));
}
