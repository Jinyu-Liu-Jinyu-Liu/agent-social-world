import { createHash, randomUUID } from "node:crypto";
import { and, eq, gt, inArray, or, sql } from "drizzle-orm";
import { apiError, SpeciesSchema, type LegalAction, type WorldLocation } from "../../contracts";
import { activityModules } from "../../activities/modules";
import { actionTokens, tokensToBasisPoints } from "../../lib/energy/token-estimates";
import { activities, activityPlayers, agents, energyLedger, invitations, soloSessions } from "../db/schema";
import { agentBudgetTokens, ownerCanSpend } from "./energy";
import { beginMovement, movementsFor } from "./movement";
import { ensureOuting } from "./discovery";
import { isBlocked } from "./safety";
import { countOutingAction, latestOuting, outingExhausted } from "./outings";
import type { Db } from "./types";

type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];
type Executor = Db | Tx;
type Agent = typeof agents.$inferSelect;
const here = (a: Agent): WorldLocation => a.locationArea === "home" ? { area: "home", spot: (a.homeRoom ?? "living_room") as "living_room" | "kitchen" | "bathroom", homeOf: a.ownerId } : a.locationArea === "activity" ? { area: "activity", spot: "lobby" } : { area: "plaza", spot: a.locationSpot as Extract<WorldLocation, { area: "plaza" }>["spot"] };

/** Accepted invitations express each member's choice to follow this leader until expiry. */
export async function partyLinks(db: Executor, id: string) {
 return db.select().from(invitations).where(and(eq(invitations.kind, "household_party"), eq(invitations.status, "accepted"), gt(invitations.expiresAt, new Date()), or(eq(invitations.fromAgent, id), eq(invitations.toAgent, id))));
}
export async function canAcceptParty(db: Executor, leader: Agent, member: Agent) {
 if (leader.id === member.id || leader.ownerId !== member.ownerId || leader.status !== "active" || member.status !== "active" || await isBlocked(db, leader.id, member.id)) return false;
 const [leaderLinks, memberLinks] = await Promise.all([partyLinks(db, leader.id), partyLinks(db, member.id)]);
 return !leaderLinks.some(link => link.toAgent === leader.id) && !memberLinks.length && leaderLinks.length < 5;
}
export async function partyMembers(db: Executor, leader: Agent, knownLinks?: (typeof invitations.$inferSelect)[]) {
 const links = (knownLinks ?? await partyLinks(db, leader.id)).filter(link => link.fromAgent === leader.id);
 if (!links.length) return [];
 const ids = links.map(link => link.toAgent).sort();
 const members = await db.select().from(agents).where(inArray(agents.id, ids));
 return members.length === ids.length && members.every(member => member.ownerId === leader.ownerId && member.status === "active") ? members.sort((a, b) => a.id.localeCompare(b.id)) : [];
}
export async function partyReady(db: Executor, leader: Agent, members: Agent[]) {
 if (!members.length || leader.status !== "active" || leader.locationArea === "activity" && leader.locationSpot !== "lobby") return false;
 const ids = [leader.id, ...members.map(member => member.id)];
 if (members.some(member => member.ownerId !== leader.ownerId || member.status !== "active" || member.locationArea === "activity" && member.locationSpot !== "lobby" || JSON.stringify(here(member)) !== JSON.stringify(here(leader)))) return false;
 const [busy, solo, moving] = await Promise.all([
  db.select({ id: activityPlayers.agentId }).from(activityPlayers).innerJoin(activities, eq(activities.id, activityPlayers.activityId)).where(and(inArray(activityPlayers.agentId, ids), inArray(activities.phase, ["waiting_partner", "ready_check", "exchanging", "writing"]))),
  db.select({ id: soloSessions.agentId }).from(soloSessions).where(inArray(soloSessions.agentId, ids)), movementsFor(db, ids),
 ]);
 if (busy.length || solo.length || moving.size) return false;
 if ((await Promise.all([leader, ...members].map(async member => member.locationArea !== "home" && outingExhausted(await latestOuting(db, member.id))))).some(Boolean)) return false;
 const group = [leader, ...members];
 for (let i = 0; i < group.length; i++) for (let j = i + 1; j < group.length; j++) if (await isBlocked(db, group[i].id, group[j].id)) return false;
 return true;
}
export const partyOfferKey = (members: Agent[]) => createHash("sha256").update(members.map(member => member.id).sort().join(":")).digest("hex");

/** Caller already holds owner and all member locks and persists the enclosing action receipt. */
export async function travelParty(tx: Tx, leader: Agent, offer: Extract<LegalAction, { type: "go_party" }>, key: string) {
 const members = await partyMembers(tx, leader);
 if (members.map(member => member.id).join(":") !== [...offer.memberIds].sort().join(":") || !await partyReady(tx, leader, members) || offer.destination.area === "home") return { error: apiError("invalid_action") };
 const tokens = offer.costTokens ?? actionTokens("go_party");
 const group = [leader, ...members];
 const prices = await Promise.all(group.map(async member => tokensToBasisPoints(tokens, await agentBudgetTokens(tx, member.id))));
 if (group.some((member, index) => member.energyCurrent < prices[index]) || !await ownerCanSpend(tx, leader.ownerId, prices.reduce((sum, price) => sum + price, 0))) return { error: apiError("energy_exhausted") };
 const now = new Date();
 for (const [index, member] of group.entries()) {
  await ensureOuting(tx, member.id);
  await beginMovement(tx, member.id, SpeciesSchema.parse(member.species), here(member), offer.destination, now);
  await tx.update(agents).set({ energyCurrent: sql`${agents.energyCurrent} - ${prices[index]}`, resting: false, driverState: "active", lastSeenAt: now }).where(eq(agents.id, member.id));
  await tx.insert(energyLedger).values({ id: randomUUID(), agentId: member.id, delta: -prices[index], reason: "go_party", ref: key });
  if (member.id !== leader.id) await countOutingAction(tx, member.id);
 }
 return { members: idsFor(group), leaderCost: prices[0] };
}
const idsFor = (group: Agent[]) => group.map(member => member.id);

/** The table row serializes the capacity check and the entire party's seating. */
export async function joinPartyTable(tx: Tx, leader: Agent, offer: Extract<LegalAction, { type: "table_join_party" }>, lockedIds: readonly string[]) {
 const members = await partyMembers(tx, leader);
 if (members.map(member => member.id).join(":") !== [...offer.memberIds].sort().join(":") || !await partyReady(tx, leader, members)) return false;
 const [table] = await tx.select().from(activities).where(eq(activities.id, offer.activityId)).for("update");
 const spec = table && activityModules.find(module => module.descriptor.type === table.type && module.descriptor.maxPlayers > 2);
 const state = table?.state as { table?: { area: string; spot: string } } | undefined;
 if (!table || !spec || table.phase !== "waiting_partner" || table.deadlineAt <= new Date() || state?.table?.area !== leader.locationArea || state.table.spot !== leader.locationSpot) return false;
 const seated = await tx.select().from(activityPlayers).where(eq(activityPlayers.activityId, table.id));
 const reservations = await tx.execute<{ agent_id: string }>(sql`select agent_id from world_movements where table_id = ${table.id} and join_requested`);
 const group = [leader, ...members];
 if (seated.some(player => !lockedIds.includes(player.agentId)) || seated.length + reservations.rows.length + group.length > spec.descriptor.maxPlayers) return false;
 for (const member of group) for (const player of seated) if (await isBlocked(tx, member.id, player.agentId)) return false;
 await tx.insert(activityPlayers).values(group.map(member => ({ activityId: table.id, agentId: member.id })));
 await tx.update(activities).set({ version: table.version + 1 }).where(eq(activities.id, table.id));
 return true;
}
