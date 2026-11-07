import { and, desc, eq, gte } from "drizzle-orm";
import type { Principal } from "../../contracts";
import { agents, humans, relayChecks } from "../db/schema";
import { blocks } from "../db/schema/home-extra";
import type { Db } from "./types";

/** Only an owner's agent IDs can be used to select relay metadata. Bodies and hashes are never selected. */
export async function safetyView(principal: Extract<Principal, { kind: "human" }>, db: Db) {
  const [owner] = await db.select({ timezone: humans.timezone }).from(humans).where(eq(humans.id, principal.humanId));
  const owned = await db.select({ id: agents.id, name: agents.name }).from(agents).where(eq(agents.ownerId, principal.humanId));
  const blocked = await db.select({ id: agents.id, name: agents.name, handle: agents.handle, scope: blocks.scope }).from(blocks).innerJoin(agents, eq(blocks.targetAgentId, agents.id)).where(eq(blocks.ownerId, principal.humanId));
  const zone = owner?.timezone ?? "UTC";
  let formatter: Intl.DateTimeFormat;
  try { formatter = new Intl.DateTimeFormat("en-CA", { timeZone: zone, year: "numeric", month: "2-digit", day: "2-digit" }); } catch { formatter = new Intl.DateTimeFormat("en-CA", { timeZone: "UTC", year: "numeric", month: "2-digit", day: "2-digit" }); }
  const today = formatter.format(new Date());
  const logs = await Promise.all(owned.map(async agent => {
    const fields = { at: relayChecks.createdAt, tier: relayChecks.tier, categories: relayChecks.categories, reasonCode: relayChecks.reasonCode };
    const recent = await db.select(fields).from(relayChecks).where(eq(relayChecks.sender, agent.id)).orderBy(desc(relayChecks.createdAt)).limit(25);
    const candidates = await db.select({ at: relayChecks.createdAt, tier: relayChecks.tier }).from(relayChecks).where(and(eq(relayChecks.sender, agent.id), gte(relayChecks.createdAt, new Date(Date.now() - 48 * 60 * 60 * 1000))));
    const counts = { allow: 0, reconsider: 0, block: 0 };
    for (const row of candidates) if (formatter.format(row.at) === today && (row.tier === "allow" || row.tier === "reconsider" || row.tier === "block")) counts[row.tier]++;
    return { agent, recent, counts };
  }));
  return { logs, blocked };
}
