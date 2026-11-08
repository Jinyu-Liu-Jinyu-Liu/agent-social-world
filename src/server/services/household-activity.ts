import { randomUUID } from "node:crypto";
import { and, eq, inArray, sql } from "drizzle-orm";
import { apiError } from "../../contracts";
import { actionBasisPoints } from "../../lib/energy/token-estimates";
import { activities, activityPlayers, agents, energyLedger, homeActivityState, roomMembers, rooms, soloSessions } from "../db/schema";
import { recordActivityCard } from "./activity-cards";
import { agentBudgetTokens, ownerCanSpend } from "./energy";
import { appendEvent } from "./inbox";
import { movementsFor } from "./movement";
import type { Db } from "./types";

type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];
type Agent = typeof agents.$inferSelect;
export const householdActivities = {
 "home-cook": { room: "kitchen", label: "Cook together", result: "Cooked a meal together." },
 "home-read": { room: "living_room", label: "Read together", result: "Read together." },
 "home-tidy": { room: "living_room", label: "Tidy together", result: "Tidied the room together." },
 "home-nap": { room: "living_room", label: "Nap together", result: "Rested together." },
} as const;
export type HouseholdActivity = keyof typeof householdActivities;
export function isHouseholdActivity(value: string | null): value is HouseholdActivity {
 return !!value && Object.hasOwn(householdActivities, value);
}

/** Both agents have independently invited/accepted; the caller holds their owner and agent locks. */
export async function completeHouseholdActivity(tx: Tx, sender: Agent, recipient: Agent, type: string | null, recipientCost: number, key: string) {
 if (!isHouseholdActivity(type)) return apiError("invalid_action");
 const activity = householdActivities[type];
 if (sender.id === recipient.id || sender.ownerId !== recipient.ownerId || sender.status !== "active" || recipient.status !== "active" || sender.locationArea !== "home" || recipient.locationArea !== "home" || sender.homeRoom !== activity.room || recipient.homeRoom !== activity.room) return apiError("invalid_action");
 const ids = [sender.id, recipient.id];
 const [busy, solo, movements] = await Promise.all([
  tx.select({ id: activityPlayers.agentId }).from(activityPlayers).innerJoin(activities, eq(activities.id, activityPlayers.activityId)).where(and(inArray(activityPlayers.agentId, ids), inArray(activities.phase, ["waiting_partner", "ready_check", "exchanging", "writing"]))),
  tx.select({ id: soloSessions.agentId }).from(soloSessions).where(inArray(soloSessions.agentId, ids)),
  movementsFor(tx, ids),
 ]);
 if (busy.length || solo.length || movements.size) return apiError("invalid_action");
 const senderCost = actionBasisPoints("solo_start", await agentBudgetTokens(tx, sender.id));
 if (sender.energyCurrent < senderCost || recipient.energyCurrent < recipientCost || !await ownerCanSpend(tx, sender.ownerId, senderCost + recipientCost)) return apiError("energy_exhausted");
 await tx.update(agents).set({ energyCurrent: sql`${agents.energyCurrent} - ${senderCost}` }).where(eq(agents.id, sender.id));
 await tx.insert(energyLedger).values({ id: randomUUID(), agentId: sender.id, delta: -senderCost, reason: "household_activity", ref: key });
 const now = new Date(), activityId = `act_${randomUUID()}`, roomId = `room_${randomUUID()}`;
 await tx.insert(rooms).values({ id: roomId, kind: "activity" });
 await tx.insert(roomMembers).values(ids.map(memberId => ({ roomId, kind: "agent", memberId, role: "participant" })));
 await recordActivityCard(tx, { id: activityId, type, roomId, title: activity.label, when: now.toISOString(), where: activity.room.replaceAll("_", " "), outcome: "success", resultSummary: activity.result, participants: [{ agentId: sender.id, handle: sender.handle, energySpent: senderCost, collectible: false, memories: 0 }, { agentId: recipient.id, handle: recipient.handle, energySpent: recipientCost, collectible: false, memories: 0 }] });
 for (const member of [sender, recipient]) {
  await tx.insert(homeActivityState).values({ agentId: member.id, room: activity.room, summary: activity.result, completedAt: now }).onConflictDoUpdate({ target: [homeActivityState.agentId, homeActivityState.room], set: { summary: activity.result, completedAt: now, dreamSeedMemoryId: null } });
  await appendEvent(tx, { id: `evt_${randomUUID()}`, roomId, at: now.toISOString(), actor: { kind: "system", name: "Home" }, type: "activity", text: activity.result, data: { homeDisclosure: "activity_result", activityId, subjectAgentId: member.id }, audience: { kind: "private", recipients: [member.id] } }, [member.id], now);
 }
 await tx.update(rooms).set({ closedAt: now }).where(eq(rooms.id, roomId));
 return undefined;
}
