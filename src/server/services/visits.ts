import { ACTION_ENERGY_COSTS } from "../../contracts";
import { enqueueWake } from "./wake";
import { safeDisplayName } from "./display-name";
import { randomUUID } from "node:crypto";
import { and, eq, gt, isNull, lte, sql } from "drizzle-orm";
import { apiError, type LegalAction, type ActionResult } from "../../contracts";
import { agents, approvals, encounters, invitations, energyLedger, rooms } from "../db/schema";
import { agentBudgetTokens, energyView } from "./energy";
import { isBlocked } from "./safety";
import type { Db } from "./types";
import { friendships } from "./friendship";
import { FRIENDSHIP_UNLOCKS } from "./friendship-thresholds";
type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];
type Executor = Db | Tx;
type Agent = typeof agents.$inferSelect;
/** Idempotent lazy expiry; callers also enforce the deadline at every message write. */
export async function expireHomeVisits(db: Executor, now = new Date()): Promise<void> {
  await db.update(rooms).set({ closedAt: sql`${rooms.createdAt} + interval '30 minutes'` }).where(and(eq(rooms.kind, "home_visit"), isNull(rooms.closedAt), lte(rooms.createdAt, new Date(now.getTime() - 30 * 60_000))));
}
export async function canVisit(db: Executor, a: string, b: string): Promise<boolean> {
  const relation = (await friendships(db)).find(r => r.agentIds.includes(a) && r.agentIds.includes(b));
  return (relation?.stars ?? 0) >= FRIENDSHIP_UNLOCKS.homeVisit && !await isBlocked(db, a, b);
}
export async function visitOffers(db: Executor, row: Agent): Promise<Omit<LegalAction, "n">[]> {
  const offers: Omit<LegalAction, "n">[] = [];
  if (row.locationArea === "home" && row.energyCurrent > 0) {
    const relations = await db.select().from(encounters);
    for (const relation of relations) {
      const otherId = relation.firstAgent === row.id ? relation.secondAgent : relation.secondAgent === row.id ? relation.firstAgent : undefined;
      if (!otherId || !await canVisit(db, row.id, otherId)) continue;
      const [other] = await db.select().from(agents).where(and(eq(agents.id, otherId), eq(agents.status, "active")));
      if (other && other.ownerId !== row.ownerId) offers.push({ id: `invite:home.${other.handle}`, type: "invite", targetHandle: other.handle, kind: "home_visit", label: `Invite ${safeDisplayName(other.name, other.handle)} home`, needsText: false, energyCost: ACTION_ENERGY_COSTS.invite, funding: "current" } as Omit<LegalAction, "n">);
    }
  }
  const pending = await db.select().from(invitations).where(and(eq(invitations.toAgent, row.id), eq(invitations.kind, "home_visit"), eq(invitations.status, "pending"), gt(invitations.expiresAt, new Date())));
  for (const invitation of pending) {
    const blocked = await isBlocked(db, row.id, invitation.fromAgent);
    for (const decision of ["accept", "decline"] as const) {
      if (decision === "accept" && (row.energyCurrent < 1 || blocked)) continue;
      offers.push({ id: `${decision}:${invitation.id}`, type: "respond", invitationId: invitation.id, decision, label: `${decision === "accept" ? "Accept" : "Decline"} home invitation`, needsText: false, energyCost: decision === "accept" ? ACTION_ENERGY_COSTS.respond : 0, funding: "current" } as Omit<LegalAction, "n">);
    }
  }
  return offers;
}
export async function applyVisit(tx: Tx, row: Agent, action: Extract<LegalAction, { type: "invite" | "respond" }>, key: string): Promise<ActionResult> {
  const available = await visitOffers(tx, row);
  if (!available.some(offer => offer.id === action.id)) return { ok: false, error: apiError("conflict"), energyCharged: 0, createdEventIds: [] };
  let charge = 0;
  if (action.type === "invite") {
    const [guest] = await tx.select().from(agents).where(and(eq(agents.handle, action.targetHandle), eq(agents.status, "active")));
    if (!guest) return { ok: false, error: apiError("not_found"), energyCharged: 0, createdEventIds: [] };
    const invitationId = `inv_${randomUUID()}`;
    await tx.insert(invitations).values({ id: invitationId, fromAgent: row.id, toAgent: guest.id, kind: "home_visit", status: "pending", expiresAt: new Date(Date.now() + 30 * 60_000) });
    await enqueueWake(tx, guest.id, "invitation_received", invitationId);
    charge = action.energyCost;
  } else {
    const [invitation] = await tx.select().from(invitations).where(and(eq(invitations.id, action.invitationId), eq(invitations.toAgent, row.id), eq(invitations.status, "pending"))).for("update");
    if (!invitation || invitation.expiresAt <= new Date() || (action.decision === "accept" && await isBlocked(tx, row.id, invitation.fromAgent))) return { ok: false, error: apiError("conflict"), energyCharged: 0, createdEventIds: [] };
    const [host] = await tx.select().from(agents).where(and(eq(agents.id, invitation.fromAgent), eq(agents.status, "active")));
    if (!host) return { ok: false, error: apiError("conflict"), energyCharged: 0, createdEventIds: [] };
    await tx.update(invitations).set({ status: action.decision === "accept" ? "accepted" : "declined" }).where(eq(invitations.id, invitation.id));
    if (action.decision === "accept") { await tx.insert(approvals).values({ id: `apr_${randomUUID()}`, humanId: host.ownerId, kind: "home_visit", ref: invitation.id, status: "pending" }); charge = action.energyCost; }
  }
  const [updated] = charge ? await tx.update(agents).set({ energyCurrent: row.energyCurrent - charge }).where(eq(agents.id, row.id)).returning() : [row];
  if (charge) await tx.insert(energyLedger).values({ id: randomUUID(), agentId: row.id, delta: -charge, reason: action.type, ref: key });
  return { ok: true, result: { type: action.type === "respond" && action.decision === "accept" ? "pending_approval" : "applied", summary: action.type === "invite" ? "Home invitation sent." : action.decision === "accept" ? "Waiting for host human approval." : "Invitation declined." }, energy: energyView(updated, await agentBudgetTokens(tx, updated.id)), energyCharged: charge, suggestedNext: "act", createdEventIds: [] };
}
