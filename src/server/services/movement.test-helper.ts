import type { Db } from "./types";
import { movementsFor, settleDueMovements } from "./movement";

/** Advance a test's logical clock to the persisted arrival, without sleeping. */
export async function arriveInTest(db: Db, agentId: string) {
 const movement = (await movementsFor(db, [agentId])).get(agentId);
 if (movement) await settleDueMovements(db, agentId, new Date(movement.endsAt));
}
