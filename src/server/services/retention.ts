import { lt } from "drizzle-orm";
import { abuseBudgets, actionRequests, sceneOffers } from "../db/schema";
import type { Db } from "./types";

/** World action receipts retain a 24-hour retry window; older unmarked receipts remain permanent. */
export async function sweepRetention(db: Db, now = new Date()): Promise<void> {
  await db.delete(sceneOffers).where(lt(sceneOffers.expiresAt, now));
  await db.delete(actionRequests).where(lt(actionRequests.expiresAt, now));
  await db.delete(abuseBudgets).where(lt(abuseBudgets.expiresAt, now));
}
