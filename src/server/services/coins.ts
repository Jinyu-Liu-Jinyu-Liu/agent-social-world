import { recordChoreography } from "./choreography";
import { createHash } from "node:crypto";
import { and, eq, gte, sql } from "drizzle-orm";
import { apiError, type Principal } from "../../contracts";
import { items } from "../../content/items/catalog";
import { rewards, shopPrices } from "../../content/shop/catalog";
import { actionRequests, agents, coinAllowances, coinLedger, inventoryItems } from "../db/schema";
import { grantItem } from "./inventory";
import type { Db, ServiceResult } from "./types";

type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];
type Executor = Db | Tx;
const invalid = (message: string) => ({ ok: false as const, error: { ...apiError("invalid_action"), message } });
const utcDay = () => { const now = new Date(); return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())); };
export async function balance(db: Executor, agentId: string) {
  const [row] = await db.select({ total: sql<number>`coalesce(sum(${coinLedger.delta}), 0)::int` }).from(coinLedger).where(eq(coinLedger.agentId, agentId));
  return row.total;
}
/** Call only inside a transaction after locking the agent row. A stable source key prevents duplicate credit. */
export async function creditCoins(tx: Tx, agentId: string, key: string, amount: number, reason: string) {
  if (!Number.isSafeInteger(amount) || amount <= 0) throw Error("Invalid coin credit");
  await tx.insert(coinLedger).values({ agentId, key, delta: amount, reason }).onConflictDoNothing();
}
export async function awardActivity(tx: Tx, agentId: string, source: string) {
  await creditCoins(tx, agentId, `activity:${source}`, rewards.activity, "earned_activity");
  await creditCoins(tx, agentId, "achievement:first_activity", rewards.achievement, "earned_achievement");
  await creditCoins(tx, agentId, `daily:${utcDay().toISOString().slice(0, 10)}`, rewards.dailyGoal, "earned_daily_goal");
}
export async function shopView(principal: Principal, db: Db, agentId?: string) {
  const id = principal.kind === "agent" ? principal.agentId : agentId;
  if (!id) return { ok: false as const, error: apiError("invalid_action") };
  const [agent] = await db.select().from(agents).where(eq(agents.id, id));
  if (!agent || agent.status !== "active" || (principal.kind === "human" ? agent.ownerId !== principal.humanId : agent.ownerId !== principal.ownerId)) return { ok: false as const, error: apiError("forbidden") };
  const [allowance] = await db.select().from(coinAllowances).where(eq(coinAllowances.agentId, id));
  const inventory = principal.kind === "human" ? await db.select().from(inventoryItems).where(eq(inventoryItems.agentId, id)) : [];
  return { ok: true as const, value: { balance: await balance(db, id), dailyLimit: allowance?.dailyLimit ?? 0, inventory: inventory.filter(i => i.location === "inventory" && !i.equippedSlot).map(i => ({ id: i.id, name: items[i.definitionId]?.name ?? "Unknown item", quantity: i.quantity })), items: Object.entries(shopPrices).map(([definitionId, price]) => ({ ...items[definitionId], price })) } };
}
async function claim(tx: Tx, principal: Principal, key: string, body: unknown) {
  const actorId = principal.kind === "human" ? principal.humanId : principal.agentId;
  const hash = createHash("sha256").update(JSON.stringify(body)).digest("hex");
  const [entry] = await tx.insert(actionRequests).values({ actorKind: principal.kind, actorId, idempotencyKey: key, requestHash: hash, status: "pending" }).onConflictDoNothing().returning();
  if (entry) return { actorId, hash, prior: undefined };
  const [old] = await tx.select().from(actionRequests).where(and(eq(actionRequests.actorKind, principal.kind), eq(actionRequests.actorId, actorId), eq(actionRequests.idempotencyKey, key)));
  return { actorId, hash, prior: old && old.requestHash === hash && old.status === "completed" ? old.receipt as ServiceResult<{ summary: string }> : { ok: false as const, error: apiError("conflict") } };
}
async function save(tx: Tx, principal: Principal, actorId: string, key: string, result: ServiceResult<{ summary: string }>) {
  await tx.update(actionRequests).set({ status: "completed", receipt: result, expiresAt: null }).where(and(eq(actionRequests.actorKind, principal.kind), eq(actionRequests.actorId, actorId), eq(actionRequests.idempotencyKey, key)));
  return result;
}
export async function purchase(principal: Principal, db: Db, input: { agentId: string; definitionId: string; idempotencyKey: string }): Promise<ServiceResult<{ summary: string }>> {
  return db.transaction(async tx => {
    const [agent] = await tx.select().from(agents).where(eq(agents.id, input.agentId)).for("update");
    if (!agent || agent.status !== "active" || (principal.kind === "human" ? agent.ownerId !== principal.humanId : agent.id !== principal.agentId || agent.ownerId !== principal.ownerId)) return { ok: false, error: apiError("forbidden") };
    const c = await claim(tx, principal, input.idempotencyKey, ["purchase", input.agentId, input.definitionId]); if (c.prior) return c.prior;
    const price = Object.hasOwn(shopPrices, input.definitionId) ? shopPrices[input.definitionId] : undefined;
    if (!price || !items[input.definitionId]) return save(tx, principal, c.actorId, input.idempotencyKey, invalid("Item is not for sale."));
    if (await balance(tx, agent.id) < price) return save(tx, principal, c.actorId, input.idempotencyKey, invalid("Not enough coins."));
    if (principal.kind === "agent") {
      const [limit] = await tx.select().from(coinAllowances).where(eq(coinAllowances.agentId, agent.id));
      const [spent] = await tx.select({ total: sql<number>`coalesce(-sum(${coinLedger.delta}),0)::int` }).from(coinLedger).where(and(eq(coinLedger.agentId, agent.id), eq(coinLedger.reason, "agent_purchase"), gte(coinLedger.createdAt, utcDay())));
      const [earned] = await tx.select({ total: sql<number>`coalesce(sum(case when ${coinLedger.reason} like 'earned_%' or ${coinLedger.delta} < 0 then ${coinLedger.delta} else 0 end),0)::int` }).from(coinLedger).where(eq(coinLedger.agentId, agent.id));
      if (spent.total + price > (limit?.dailyLimit ?? 0) || earned.total < price) return save(tx, principal, c.actorId, input.idempotencyKey, invalid("Owner allowance or earned coins are insufficient."));
    }
    if (!await grantItem(tx, agent.id, input.definitionId, "shop")) return save(tx, principal, c.actorId, input.idempotencyKey, invalid("Inventory is full."));
    await tx.insert(coinLedger).values({ agentId: agent.id, key: `purchase:${principal.kind}:${c.actorId}:${input.idempotencyKey}`, delta: -price, reason: principal.kind === "agent" ? "agent_purchase" : "owner_purchase" });
    if (principal.kind === "agent") await recordChoreography(tx, agent.id, agent.ownerId, { type: "purchase" }, agent.locationArea, agent.locationArea === "home" ? agent.homeRoom : agent.locationSpot);
    return save(tx, principal, c.actorId, input.idempotencyKey, { ok: true, value: { summary: `Purchased ${items[input.definitionId].name} for ${price} coins.` } });
  });
}
export async function setAllowance(principal: Principal, db: Db, input: { agentId: string; dailyLimit: number; idempotencyKey: string }): Promise<ServiceResult<{ summary: string }>> {
  if (principal.kind !== "human") return { ok: false, error: apiError("forbidden") };
  return db.transaction(async tx => {
    const [agent] = await tx.select().from(agents).where(eq(agents.id, input.agentId)).for("update");
    if (!agent || agent.ownerId !== principal.humanId || agent.status !== "active") return { ok: false, error: apiError("forbidden") };
    const c = await claim(tx, principal, input.idempotencyKey, ["allowance", input.agentId, input.dailyLimit]); if (c.prior) return c.prior;
    await tx.insert(coinAllowances).values({ agentId: agent.id, dailyLimit: input.dailyLimit }).onConflictDoUpdate({ target: coinAllowances.agentId, set: { dailyLimit: input.dailyLimit } });
    return save(tx, principal, c.actorId, input.idempotencyKey, { ok: true, value: { summary: `Daily allowance set to ${input.dailyLimit} coins.` } });
  });
}
