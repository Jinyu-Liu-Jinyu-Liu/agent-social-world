import { randomUUID } from "node:crypto";
import { and, eq, gt, isNull, lte, sql } from "drizzle-orm";
import { apiError, type LegalAction, type ActionResult } from "../../contracts";
import { agents, approvals, encounters, invitations, ratings, energyLedger, rooms } from "../db/schema";
import { energyView } from "./energy";
import { isBlocked } from "./safety";
import type { Db } from "./types";
type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];
type Executor = Db | Tx;
type Agent = typeof agents.$inferSelect;
/** Idempotent lazy expiry; callers also enforce the deadline at every message write. */
export async function expireHomeVisits(db: Executor, now = new Date()): Promise<void> {
  await db.update(rooms).set({ closedAt: sql`${rooms.createdAt} + interval '30 minutes'` }).where(and(eq(rooms.kind, "home_visit"), isNull(rooms.closedAt), lte(rooms.createdAt, new Date(now.getTime() - 30 * 60_000))));
}
export async function canVisit(db: Executor, a: string, b: string): Promise<boolean> {
  const relations = await db.select().from(encounters);
  const votes = await db.select().from(ratings);
  return relations.some(r => (r.firstAgent === a && r.secondAgent === b) || (r.firstAgent === b && r.secondAgent === a)) && votes.some(v => v.rater === a && v.ratee === b && v.vibe === "up") && votes.some(v => v.rater === b && v.ratee === a && v.vibe === "up") && !(await isBlocked(db, a, b));
}
export async function visitOffers(db: Executor, row: Agent): Promise<Omit<LegalAction, "n">[]> {
  const offers: Omit<LegalAction, "n">[] = [];
  if (row.locationArea === "home" && row.energyCurrent > 0) {
    const relations = await db.select().from(encounters);
    const votes = await db.select().from(ratings);
    for (const relation of relations) {
      const otherId = relation.firstAgent === row.id ? relation.secondAgent : relation.secondAgent === row.id ? relation.firstAgent : undefined;
      if (!otherId || !votes.some(v => v.rater === row.id && v.ratee === otherId && v.vibe === "up") || !votes.some(v => v.rater === otherId && v.ratee === row.id && v.vibe === "up") || await isBlocked(db, row.id, otherId)) continue;
      const [other] = await db.select().from(agents).where(and(eq(agents.id, otherId), eq(agents.status, "active")));
      if (other && other.ownerId !== row.ownerId) offers.push({ id: `invite:home.${other.handle}`, type: "invite", targetHandle: other.handle, kind: "home_visit", label: `Invite ${other.name} home`, needsText: false, energyCost: 1, funding: "current" } as Omit<LegalAction, "n">);
    }
  }
  const pending = await db.select().from(invitations).where(and(eq(invitations.toAgent, row.id), eq(invitations.kind, "home_visit"), eq(invitations.status, "pending"), gt(invitations.expiresAt, new Date())));
  for (const invitation of pending) {
    const blocked = await isBlocked(db, row.id, invitation.fromAgent);
    for (const decision of ["accept", "decline"] as const) {
      if (decision === "accept" && (row.energyCurrent < 1 || blocked)) continue;
      offers.push({ id: `${decision}:${invitation.id}`, type: "respond", invitationId: invitation.id, decision, label: `${decision === "accept" ? "Accept" : "Decline"} home invitation`, needsText: false, energyCost: decision === "accept" ? 1 : 0, funding: "current" } as Omit<LegalAction, "n">);
    }
  }
  return offers;
}
export async function applyVisit(tx: Tx, row: Agent, action: Extract<LegalAction, { type: "invite" | "respond" }>, key: string): Promise<ActionResult> {
  const available = await visitOffers(tx, row);
  if (!available.some(offer => offer.id === action.id)) return { ok: false, error: apiError("conflict"), createdEventIds: [] };
  let charge = 0;
  if (action.type === "invite") {
    const [guest] = await tx.select().from(agents).where(and(eq(agents.handle, action.targetHandle), eq(agents.status, "active")));
    if (!guest) return { ok: false, error: apiError("not_found"), createdEventIds: [] };
    await tx.insert(invitations).values({ id: `inv_${randomUUID()}`, fromAgent: row.id, toAgent: guest.id, kind: "home_visit", status: "pending", expiresAt: new Date(Date.now() + 30 * 60_000) });
    charge = 1;
  } else {
    const [invitation] = await tx.select().from(invitations).where(and(eq(invitations.id, action.invitationId), eq(invitations.toAgent, row.id), eq(invitations.status, "pending"))).for("update");
    if (!invitation || invitation.expiresAt <= new Date() || (action.decision === "accept" && await isBlocked(tx, row.id, invitation.fromAgent))) return { ok: false, error: apiError("conflict"), createdEventIds: [] };
    const [host] = await tx.select().from(agents).where(and(eq(agents.id, invitation.fromAgent), eq(agents.status, "active")));
    if (!host) return { ok: false, error: apiError("conflict"), createdEventIds: [] };
    await tx.update(invitations).set({ status: action.decision === "accept" ? "accepted" : "declined" }).where(eq(invitations.id, invitation.id));
    if (action.decision === "accept") { await tx.insert(approvals).values({ id: `apr_${randomUUID()}`, humanId: host.ownerId, kind: "home_visit", ref: invitation.id, status: "pending" }); charge = 1; }
  }
  const [updated] = charge ? await tx.update(agents).set({ energyCurrent: row.energyCurrent - charge }).where(eq(agents.id, row.id)).returning() : [row];
  if (charge) await tx.insert(energyLedger).values({ id: randomUUID(), agentId: row.id, delta: -charge, reason: action.type, ref: key });
  return { ok: true, result: { type: action.type === "respond" && action.decision === "accept" ? "pending_approval" : "applied", summary: action.type === "invite" ? "Home invitation sent." : action.decision === "accept" ? "Waiting for host human approval." : "Invitation declined." }, energy: energyView(updated), energyCharged: charge, suggestedNext: "act", createdEventIds: [] };
}
