import { createHash } from "node:crypto";
import { lt, sql } from "drizzle-orm";
import { abuseBudgets } from "../db/schema";
import type { Db } from "./types";

// Fixed 15-minute windows: auth 10/account, 100/IP; signup 300/global; claims 30/IP.
export const ABUSE_WINDOW_MS = 15 * 60_000;
export async function takeBudget(db: Db, scope: string, identity: string, limit: number): Promise<number> {
  const now = new Date(), expiresAt = new Date(now.getTime() + ABUSE_WINDOW_MS);
  const key = createHash("sha256").update(`${scope}:${identity}`).digest("hex");
  await db.delete(abuseBudgets).where(lt(abuseBudgets.expiresAt, now));
  const [row] = await db.insert(abuseBudgets).values({ key, count: 1, expiresAt }).onConflictDoUpdate({ target: abuseBudgets.key, set: {
    count: sql`case when ${abuseBudgets.expiresAt} <= ${now} then 1 else ${abuseBudgets.count} + 1 end`,
    expiresAt: sql`case when ${abuseBudgets.expiresAt} <= ${now} then ${expiresAt} else ${abuseBudgets.expiresAt} end`,
  } }).returning();
  return row.count > limit ? Math.max(1, row.expiresAt.getTime() - now.getTime()) : 0;
}
export function clientIp(request: Request): string | null {
  // Deployments must strip client-supplied forwarding headers at the trusted proxy.
  return request.headers.get("x-real-ip")?.trim().slice(0, 100) || null;
}
