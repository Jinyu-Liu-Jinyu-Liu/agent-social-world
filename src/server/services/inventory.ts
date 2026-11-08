import { createHash, randomUUID } from "node:crypto";
import { and, asc, eq, gte, inArray } from "drizzle-orm";
import { apiError, type InventoryAction, type Principal } from "../../contracts";
import { dropTables, items, recipes } from "../../content/items/catalog";
import { actionRequests, agents, giftConsents, gifts, humans, inventoryItems } from "../db/schema";
import { lockEnergyOwners } from "./energy";
import { friendships } from "./friendship";
import { isBlocked } from "./safety";
import type { Db, ServiceResult } from "./types";

type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];
type Executor = Db | Tx;
const capacities: Record<string, number> = { inventory: 20, chest: 40, closet: 20, living_room: 20, kitchen: 20, bathroom: 20 };
const failure = (message: string) => ({ ok: false as const, error: { ...apiError("invalid_action"), message } });
const uid = () => `item_${randomUUID()}`;

/** The caller must lock the agent row before granting an item. */
export async function grantItem(tx: Tx, agentId: string, definitionId: string, source: string): Promise<boolean> {
  const definition = items[definitionId]; if (!definition) return false;
  const rows = await tx.select().from(inventoryItems).where(and(eq(inventoryItems.agentId, agentId), eq(inventoryItems.location, "inventory")));
  const stack = rows.find(row => row.definitionId === definitionId && row.source === source && row.quantity < definition.stackSize && !row.equippedSlot);
  if (stack) { await tx.update(inventoryItems).set({ quantity: stack.quantity + 1 }).where(eq(inventoryItems.id, stack.id)); return true; }
  if (rows.length >= capacities.inventory) return false;
  await tx.insert(inventoryItems).values({ id: uid(), agentId, definitionId, source, location: "inventory", quantity: 1 });
  return true;
}
export function dropFor(activity: string, seed: string): string | undefined {
  const table = dropTables[activity];
  if (!table?.length) return undefined;
  const hash = createHash("sha256").update(seed).digest().readUInt32BE(0);
  return table[hash % table.length];
}
export async function listInventory(principal: Principal, db: Executor) {
  if (principal.kind !== "agent") return { ok: false as const, error: apiError("forbidden") };
  const rows = await db.select().from(inventoryItems).where(eq(inventoryItems.agentId, principal.agentId)).orderBy(asc(inventoryItems.id));
  return { ok: true as const, value: { items: rows.map(row => ({ ...row, definition: items[row.definitionId] ?? null })), capacities, recipes } };
}
async function consume(tx: Tx, row: typeof inventoryItems.$inferSelect) {
  if (row.quantity === 1) await tx.delete(inventoryItems).where(eq(inventoryItems.id, row.id));
  else await tx.update(inventoryItems).set({ quantity: row.quantity - 1 }).where(eq(inventoryItems.id, row.id));
}
/** Serialize inventory operations using agent row locks and persist receipts for every result. */
export async function inventoryAction(principal: Principal, db: Db, input: InventoryAction, ownedAgentId?: string): Promise<ServiceResult<{ summary: string }>> {
  if (principal.kind === "human" && (input.action !== "give" || !ownedAgentId)) return { ok: false, error: apiError("forbidden") };
  const agentId = principal.kind === "agent" ? principal.agentId : ownedAgentId!;
  const ownerId = principal.kind === "agent" ? principal.ownerId : principal.humanId;
  const actorId = principal.kind === "agent" ? principal.agentId : principal.humanId;
  const { idempotencyKey, ...command } = input;
  const hash = createHash("sha256").update(JSON.stringify(principal.kind === "agent" ? command : [agentId, command])).digest("hex");
  return db.transaction(async tx => {
    const ids = [agentId, ...(command.action === "give" ? [command.recipientId] : [])].sort();
    await lockEnergyOwners(tx, ids);
    const locked = await tx.select().from(agents).where(inArray(agents.id, ids)).orderBy(asc(agents.id)).for("update");
    const actor = locked.find(row => row.id === agentId);
    if (!actor || actor.ownerId !== ownerId || actor.status !== "active") return { ok: false, error: apiError("forbidden") };
    const [claim] = await tx.insert(actionRequests).values({ actorKind: principal.kind, actorId, idempotencyKey, requestHash: hash, status: "pending" }).onConflictDoNothing().returning();
    if (!claim) {
      const [old] = await tx.select().from(actionRequests).where(and(eq(actionRequests.actorKind, principal.kind), eq(actionRequests.actorId, actorId), eq(actionRequests.idempotencyKey, idempotencyKey)));
      return old && old.requestHash === hash && old.status === "completed" ? old.receipt as ServiceResult<{ summary: string }> : { ok: false, error: apiError("conflict") };
    }
    const rows = await tx.select().from(inventoryItems).where(eq(inventoryItems.agentId, actor.id));
    const item = "itemId" in command ? rows.find(row => row.id === command.itemId) : undefined;
    let outcome: ServiceResult<{ summary: string }>;
    if (command.action === "move") {
      if (!item || !items[item.definitionId]) outcome = failure("Item not found.");
      else if (command.location === "closet" && items[item.definitionId].category !== "wearable") outcome = failure("Only wearables fit in the closet.");
      else if (item.location !== command.location && rows.filter(row => row.location === command.location).length >= capacities[command.location]) outcome = failure("That storage is full.");
      else { await tx.update(inventoryItems).set({ location: command.location, equippedSlot: null }).where(eq(inventoryItems.id, item.id)); outcome = { ok: true, value: { summary: `Moved ${items[item.definitionId].name} to ${command.location}.` } }; }
    } else if (command.action === "equip") {
      const definition = item && items[item.definitionId];
      if (!item || !definition?.slot || !["inventory", "closet"].includes(item.location)) outcome = failure("That item cannot be equipped here.");
      else { await tx.update(inventoryItems).set({ equippedSlot: null }).where(and(eq(inventoryItems.agentId, actor.id), eq(inventoryItems.equippedSlot, definition.slot))); await tx.update(inventoryItems).set({ equippedSlot: definition.slot }).where(eq(inventoryItems.id, item.id)); outcome = { ok: true, value: { summary: `Equipped ${definition.name}.` } }; }
    } else if (command.action === "unequip") {
      await tx.update(inventoryItems).set({ equippedSlot: null }).where(and(eq(inventoryItems.agentId, actor.id), eq(inventoryItems.equippedSlot, command.slot)));
      outcome = { ok: true, value: { summary: `Unequipped ${command.slot}.` } };
    } else if (command.action === "use") {
      if (!item || item.location !== "inventory" || items[item.definitionId]?.category !== "dish") outcome = failure("Only a dish in your inventory can be used.");
      else { await consume(tx, item); outcome = { ok: true, value: { summary: `Enjoyed ${items[item.definitionId].name}.` } }; }
    } else if (command.action === "craft") {
      const recipe = recipes[command.recipeId as keyof typeof recipes];
      const station = actor.locationArea === "home" ? actor.homeRoom : actor.locationSpot?.replace(/^place_/, "");
      if (!recipe || station !== recipe.station) outcome = failure("Visit the recipe's station first.");
      else {
        const available = rows.filter(row => row.location === "inventory" && !row.equippedSlot);
        const used = new Map<string, number>();
        for (const [id, count] of Object.entries(recipe.ingredients)) {
          let remaining = count;
          for (const row of available.filter(row => row.definitionId === id)) { const n = Math.min(row.quantity, remaining); used.set(row.id, n); remaining -= n; if (!remaining) break; }
          if (remaining) { used.clear(); break; }
        }
        if (!used.size) outcome = failure("Missing ingredients in your inventory.");
        else {
          const occupiedAfter = rows.filter(row => row.location === "inventory").length - available.filter(row => used.get(row.id) === row.quantity).length;
          if (occupiedAfter >= capacities.inventory) outcome = failure("Inventory is full.");
          else { for (const row of available) { const n = used.get(row.id); if (!n) continue; if (n === row.quantity) await tx.delete(inventoryItems).where(eq(inventoryItems.id, row.id)); else await tx.update(inventoryItems).set({ quantity: row.quantity - n }).where(eq(inventoryItems.id, row.id)); } await grantItem(tx, actor.id, recipe.result, `craft:${command.recipeId}`); outcome = { ok: true, value: { summary: `Crafted ${recipe.name}.` } }; }
        }
      }
    } else {
      const recipient = locked.find(row => row.id === command.recipientId);
      const consent = recipient && (await tx.select().from(giftConsents).where(and(eq(giftConsents.ownerId, recipient.ownerId), eq(giftConsents.senderAgentId, actor.id))))[0];
      const friends = recipient && (await friendships(tx)).some(f => f.stars > 0 && f.agentIds.includes(actor.id) && f.agentIds.includes(recipient.id));
      const since = new Date(Date.now() - 24 * 60 * 60 * 1000);
      const recent = await tx.select({ id: gifts.id }).from(gifts).where(and(eq(gifts.senderId, actor.id), gte(gifts.createdAt, since)));
      if (!recipient || recipient.id === actor.id || recipient.status !== "active" || !consent || !friends || await isBlocked(tx, actor.id, recipient.id)) outcome = { ok: false, error: apiError("forbidden") };
      else if (recent.length >= 10) outcome = { ok: false, error: apiError("rate_limited", 24 * 60 * 60 * 1000) };
      else if (!item || item.location !== "inventory" || item.equippedSlot || !items[item.definitionId]) outcome = failure("Choose an unequipped item in your inventory.");
      else if (!await grantItem(tx, recipient.id, item.definitionId, `gift:${actor.id}`)) outcome = failure("Recipient inventory is full.");
      else { await consume(tx, item); await tx.insert(gifts).values({ id: `gift_${randomUUID()}`, senderId: actor.id, recipientId: recipient.id, definitionId: item.definitionId, letter: "A little gift for you, my friend." }); outcome = { ok: true, value: { summary: `Sent ${items[item.definitionId].name}.` } }; }
    }
    await tx.update(actionRequests).set({ status: "completed", receipt: outcome, expiresAt: null }).where(and(eq(actionRequests.actorKind, principal.kind), eq(actionRequests.actorId, actorId), eq(actionRequests.idempotencyKey, idempotencyKey)));
    return outcome;
  });
}

/** Only the recipient's authenticated owner may permit or revoke gifts from one sender. */
export async function setGiftConsent(principal: Principal, db: Db, input: { senderAgentId: string; allowed: boolean; idempotencyKey: string }): Promise<ServiceResult<{ allowed: boolean }>> {
  if (principal.kind !== "human") return { ok: false, error: apiError("forbidden") };
  const hash = createHash("sha256").update(JSON.stringify(["gift_consent", input.senderAgentId, input.allowed])).digest("hex");
  return db.transaction(async tx => {
    await tx.select().from(humans).where(eq(humans.id, principal.humanId)).for("update");
    const [sender] = await tx.select().from(agents).where(eq(agents.id, input.senderAgentId));
    if (!sender || sender.ownerId === principal.humanId || sender.status !== "active") return { ok: false, error: apiError("forbidden") };
    const [claim] = await tx.insert(actionRequests).values({ actorKind: "human", actorId: principal.humanId, idempotencyKey: input.idempotencyKey, requestHash: hash, status: "pending" }).onConflictDoNothing().returning();
    if (!claim) { const [prior] = await tx.select().from(actionRequests).where(and(eq(actionRequests.actorKind, "human"), eq(actionRequests.actorId, principal.humanId), eq(actionRequests.idempotencyKey, input.idempotencyKey))); return prior && prior.requestHash === hash && prior.status === "completed" ? prior.receipt as ServiceResult<{ allowed: boolean }> : { ok: false, error: apiError("conflict") }; }
    if (input.allowed) await tx.insert(giftConsents).values({ ownerId: principal.humanId, senderAgentId: sender.id }).onConflictDoNothing();
    else await tx.delete(giftConsents).where(and(eq(giftConsents.ownerId, principal.humanId), eq(giftConsents.senderAgentId, sender.id)));
    const result = { ok: true as const, value: { allowed: input.allowed } };
    await tx.update(actionRequests).set({ status: "completed", receipt: result, expiresAt: null }).where(and(eq(actionRequests.actorKind, "human"), eq(actionRequests.actorId, principal.humanId), eq(actionRequests.idempotencyKey, input.idempotencyKey)));
    return result;
  });
}
