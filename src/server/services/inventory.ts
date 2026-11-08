import { applyAppearance, DRESSING_SPOT } from "./appearance";
import { createHash, randomUUID } from "node:crypto";
import { and, asc, eq, gte, inArray, or, sql } from "drizzle-orm";
import { apiError, CollectibleSchema, type InventoryAction, type Principal } from "../../contracts";
import { SoloPoolSchema } from "../../content/solo";
import { dropTables, items, recipes } from "../../content/items/catalog";
import { actionRequests, agents, collectibleHolders, collectibles, giftConsents, gifts, humans, inventoryItems, legacyCardOwners, soloDraws } from "../db/schema";
import { lockEnergyOwners } from "./energy";
import { recordChoreography } from "./choreography";
import { friendships } from "./friendship";
import { isBlocked } from "./safety";
import type { Db, ServiceResult } from "./types";

type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];
type Executor = Db | Tx;
const capacities: Record<string, number> = { inventory: 20, chest: 40, closet: 20, living_room: 20, kitchen: 20, bathroom: 20 };
const failure = (message: string) => ({ ok: false as const, error: { ...apiError("invalid_action"), message } });
const uid = () => `item_${randomUUID()}`;

type ItemRow = typeof inventoryItems.$inferSelect;
type ViewedItem = ItemRow & { definition: (typeof items)[string] | null; virtual?: true; sourceActivity?: string };
const cardSource = (id: string) => `legacy:card:${id}`;
const collectibleSource = (id: string) => `legacy:collectible:${id}`;
/** Project existing draw receipts and collectible holdings into the same item interface.
 * Receipts remain unchanged; a card ownership row is created only on a requested move or gift. */
async function projectedItems(db: Executor, agentId: string): Promise<ViewedItem[]> {
  const [rows, ownDraws, holdings] = await Promise.all([
    db.select().from(inventoryItems).where(eq(inventoryItems.agentId, agentId)),
    db.select().from(soloDraws).where(eq(soloDraws.agentId, agentId)),
    db.select({ holder: collectibleHolders, item: collectibles }).from(collectibleHolders).innerJoin(collectibles, eq(collectibleHolders.collectibleId, collectibles.id)).where(eq(collectibleHolders.agentId, agentId)),
  ]);
  const claims = await db.select().from(legacyCardOwners).where(ownDraws.length ? or(eq(legacyCardOwners.ownerId, agentId), inArray(legacyCardOwners.drawId, ownDraws.map(draw => draw.id))) : eq(legacyCardOwners.ownerId, agentId));
  const refs = [...new Set([...claims.filter(c => c.ownerId === agentId).map(c => c.drawId), ...rows.filter(r => r.source.startsWith("legacy:card:")).map(r => r.source.slice("legacy:card:".length))])];
  const otherDraws = refs.length ? await db.select().from(soloDraws).where(inArray(soloDraws.id, refs)) : [];
  const draws = [...new Map([...ownDraws, ...otherDraws].map(draw => [draw.id, draw])).values()];
  const collectibleIds = rows.filter(r => r.source.startsWith("legacy:collectible:")).map(r => r.source.slice("legacy:collectible:".length));
  const extraCollectibles = collectibleIds.length ? await db.select().from(collectibles).where(inArray(collectibles.id, collectibleIds)) : [];
  const collectibleMap = new Map([...holdings.map(h => h.item), ...extraCollectibles].map(item => [item.id, item]));
  const definition = (row: ItemRow) => {
    if (row.definitionId === "legacy-card") {
      const draw = draws.find(d => cardSource(d.id) === row.source); const parsed = SoloPoolSchema.safeParse(draw?.pool); const card = parsed.success && parsed.data.cards.find(c => c.id === draw?.cardId);
      return card ? { ...items["legacy-card"], name: card.name, rarity: card.rarity } : null;
    }
    if (row.definitionId === "legacy-collectible") {
      const parsed = CollectibleSchema.safeParse(collectibleMap.get(row.source.slice("legacy:collectible:".length))?.data);
      return parsed.success ? { ...items["legacy-collectible"], name: parsed.data.title } : null;
    }
    return items[row.definitionId] ?? null;
  };
  const sourceActivity = (row: ItemRow) => {
    if (row.definitionId === "legacy-card") return draws.find(d => cardSource(d.id) === row.source)?.activity;
    if (row.definitionId === "legacy-collectible") { const parsed = CollectibleSchema.safeParse(collectibleMap.get(row.source.slice("legacy:collectible:".length))?.data); return parsed.success ? parsed.data.eventIds[0] : undefined; }
    return undefined;
  };
  const result: ViewedItem[] = rows.map(row => ({ ...row, definition: definition(row), ...(sourceActivity(row) ? { sourceActivity: sourceActivity(row) } : {}) }));
  for (const draw of ownDraws) {
    const claim = claims.find(c => c.drawId === draw.id); if (claim && claim.ownerId !== agentId) continue;
    const source = cardSource(draw.id); if (rows.some(r => r.source === source)) continue;
    const row: ItemRow = { id: source, agentId, definitionId: "legacy-card", source, location: "inventory", quantity: 1, equippedSlot: null };
    result.push({ ...row, definition: definition(row), virtual: true, sourceActivity: draw.activity });
  }
  for (const { holder, item } of holdings) {
    const source = collectibleSource(item.id); if (rows.some(r => r.source === source)) continue;
    const row: ItemRow = { id: source, agentId, definitionId: "legacy-collectible", source, location: holder.placement, quantity: 1, equippedSlot: null };
    result.push({ ...row, definition: definition(row), virtual: true, ...(sourceActivity(row) ? { sourceActivity: sourceActivity(row) } : {}) });
  }
  return result.sort((a, b) => a.id.localeCompare(b.id));
}
/** The caller holds the owner's agent locks while checking and applying placement. */
export async function canPlaceCollectible(tx: Tx, agentId: string, collectibleId: string, room: "living_room" | "kitchen" | "bathroom"): Promise<boolean> {
  const rows = await projectedItems(tx, agentId), item = rows.find(row => row.source === collectibleSource(collectibleId));
  return !!item && (item.location === room || rows.filter(row => row.location === room).length < capacities[room]);
}
async function materialize(tx: Tx, row: ViewedItem): Promise<ItemRow> {
  if (!row.virtual) return row;
  const stored = { id: uid(), agentId: row.agentId, definitionId: row.definitionId, source: row.source, location: row.location, quantity: row.quantity, equippedSlot: null };
  await tx.insert(inventoryItems).values(stored);
  if (row.definitionId === "legacy-card") await tx.insert(legacyCardOwners).values({ drawId: row.source.slice("legacy:card:".length), ownerId: row.agentId }).onConflictDoUpdate({ target: legacyCardOwners.drawId, set: { ownerId: row.agentId } });
  return stored;
}

/** The caller must lock the agent row before granting an item. */
export async function grantItem(tx: Tx, agentId: string, definitionId: string, source: string): Promise<boolean> {
  const definition = items[definitionId]; if (!definition) return false;
  const rows = (await projectedItems(tx, agentId)).filter(row => row.location === "inventory");
  const stack = rows.find(row => !row.virtual && row.definitionId === definitionId && row.source === source && row.quantity < definition.stackSize && !row.equippedSlot);
  if (stack) { await tx.update(inventoryItems).set({ quantity: stack.quantity + 1 }).where(eq(inventoryItems.id, stack.id)); return true; }
  // Starter clothing must remain available even to agents with a full inventory.
  if (rows.length >= capacities.inventory && source !== "starter") return false;
  await tx.insert(inventoryItems).values({ id: uid(), agentId, definitionId, source, location: "inventory", quantity: 1 });
  return true;
}
/** Lock the agent so simultaneous owner and agent reads cannot grant duplicates. */
export async function ensureStarterWardrobe(tx: Tx, agentId: string): Promise<void> {
  const [agent] = await tx.select({ id: agents.id }).from(agents).where(and(eq(agents.id, agentId), eq(agents.status, "active"))).for("update");
  if (!agent) return;
  const owned = await tx.select({ definitionId: inventoryItems.definitionId }).from(inventoryItems).where(eq(inventoryItems.agentId, agentId));
  for (const id of ["hat", "scarf", "glasses", "bag", "outfit"]) {
    if (!owned.some(item => item.definitionId === id) && !await grantItem(tx, agentId, id, "starter")) throw new Error(`Could not grant starter item: ${id}`);
  }
}
export function dropFor(activity: string, seed: string): string | undefined {
  const table = dropTables[activity];
  if (!table?.length) return undefined;
  const hash = createHash("sha256").update(seed).digest().readUInt32BE(0);
  return table[hash % table.length];
}
export async function listInventory(principal: Principal, db: Executor) {
  if (principal.kind !== "agent") return { ok: false as const, error: apiError("forbidden") };
  const rows = await projectedItems(db, principal.agentId);
  return { ok: true as const, value: { items: rows, capacities, recipes } };
}
/** Read a single active agent's inventory only for its authenticated owner. */
export async function listOwnedWardrobe(principal: Principal, db: Executor, agentId: string) {
  if (principal.kind !== "human") return { ok: false as const, error: apiError("forbidden") };
  const [agent] = await db.select().from(agents).where(eq(agents.id, agentId));
  if (!agent || agent.status !== "active" || agent.ownerId !== principal.humanId) return { ok: false as const, error: apiError("forbidden") };
  const rows = await projectedItems(db, agent.id);
  return { ok: true as const, value: { agentId: agent.id, items: rows.map(({ id, definitionId, quantity, location, equippedSlot }) => ({ id, definitionId, quantity, location, equippedSlot })) } };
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
    await tx.execute(sql`select set_config('asw.actor', ${principal.kind === "agent" ? principal.agentId : principal.humanId}, true)`);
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
    const rows = await projectedItems(tx, actor.id);
    const item = "itemId" in command ? rows.find(row => row.id === command.itemId) : undefined;
    let outcome: ServiceResult<{ summary: string }>;
    if (command.action === "move") {
      if (!item || !item.definition) outcome = failure("Item not found.");
      else if (item.equippedSlot && (actor.locationArea !== "plaza" || actor.locationSpot !== DRESSING_SPOT)) outcome = failure("Visit the Dressing Room to change your outfit.");
      else if (command.location === "closet" && item.definition.category !== "wearable") outcome = failure("Only wearables fit in the closet.");
      else if (item.location !== command.location && rows.filter(row => row.location === command.location).length >= capacities[command.location]) outcome = failure("That storage is full.");
      else { if (item.equippedSlot) await applyAppearance(tx, actor, { slots: { [item.equippedSlot]: null } }); const stored = await materialize(tx, item); await tx.update(inventoryItems).set({ location: command.location, equippedSlot: null }).where(eq(inventoryItems.id, stored.id));
        if (item.definitionId === "legacy-collectible" && ["living_room", "kitchen", "bathroom"].includes(command.location)) await tx.update(collectibleHolders).set({ placement: command.location }).where(and(eq(collectibleHolders.agentId, actor.id), eq(collectibleHolders.collectibleId, item.source.slice("legacy:collectible:".length))));
        outcome = { ok: true, value: { summary: `Moved ${item.definition.name} to ${command.location}.` } }; }
    } else if (command.action === "equip") {
      const definition = item && items[item.definitionId];
      if (actor.locationArea !== "plaza" || actor.locationSpot !== DRESSING_SPOT) outcome = failure("Visit the Dressing Room to change your outfit.");
      else if (!item || !definition?.slot) outcome = failure("That item cannot be equipped here.");
      else { await applyAppearance(tx, actor, { slots: { [definition.slot]: item.id } }); outcome = { ok: true, value: { summary: `Equipped ${definition.name}.` } }; }
    } else if (command.action === "unequip") {
      if (actor.locationArea !== "plaza" || actor.locationSpot !== DRESSING_SPOT) outcome = failure("Visit the Dressing Room to change your outfit.");
      else { await applyAppearance(tx, actor, { slots: { [command.slot]: null } }); outcome = { ok: true, value: { summary: `Unequipped ${command.slot}.` } }; }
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
      const family = recipient?.ownerId === actor.ownerId;
      const consent = !family && recipient && (await tx.select().from(giftConsents).where(and(eq(giftConsents.ownerId, recipient.ownerId), eq(giftConsents.senderAgentId, actor.id))))[0];
      const friends = !family && recipient && (await friendships(tx)).some(f => f.stars > 0 && f.agentIds.includes(actor.id) && f.agentIds.includes(recipient.id));
      const since = new Date(Date.now() - 24 * 60 * 60 * 1000);
      const recent = await tx.select({ id: gifts.id }).from(gifts).where(and(eq(gifts.senderId, actor.id), gte(gifts.createdAt, since)));
      if (!recipient || recipient.id === actor.id || recipient.status !== "active" || (!family && (!consent || !friends)) || await isBlocked(tx, actor.id, recipient.id)) outcome = { ok: false, error: apiError("forbidden") };
      else if (recent.length >= 10) outcome = { ok: false, error: apiError("rate_limited", 24 * 60 * 60 * 1000) };
      else if (!item || item.location !== "inventory" || item.equippedSlot || !item.definition) outcome = failure("Choose an unequipped item in your inventory.");
      else if (item.definitionId.startsWith("legacy-")) {
        const recipientItems = await projectedItems(tx, recipient.id);
        const coHolders = item.definitionId === "legacy-collectible" ? await tx.select({ agentId: collectibleHolders.agentId }).from(collectibleHolders).where(eq(collectibleHolders.collectibleId, item.source.slice("legacy:collectible:".length))) : [];
        if (recipientItems.filter(row => row.location === "inventory").length >= capacities.inventory) outcome = failure("Recipient inventory is full.");
        else if (item.definitionId === "legacy-collectible" && recipientItems.some(row => row.source === item.source)) outcome = failure("Your friend already holds this shared collectible.");
        else if (coHolders.length > 1) outcome = failure("Shared collectibles require consent from all co-holders before gifting.");
        else {
          const stored = await materialize(tx, item);
          if (item.definitionId === "legacy-card") await tx.update(legacyCardOwners).set({ ownerId: recipient.id }).where(eq(legacyCardOwners.drawId, item.source.slice("legacy:card:".length)));
          else {
            const collectibleId = item.source.slice("legacy:collectible:".length);
            const [original] = await tx.select().from(collectibles).where(eq(collectibles.id, collectibleId)).for("update");
            const parsed = CollectibleSchema.safeParse(original?.data); if (!parsed.success) throw Error("Invalid collectible receipt");
            await tx.update(collectibleHolders).set({ agentId: recipient.id }).where(and(eq(collectibleHolders.agentId, actor.id), eq(collectibleHolders.collectibleId, collectibleId)));
            await tx.update(collectibles).set({ data: { ...parsed.data, holders: [...new Set(parsed.data.holders.filter(id => id !== actor.id).concat(recipient.id))] } }).where(eq(collectibles.id, collectibleId));
          }
          await tx.update(inventoryItems).set({ agentId: recipient.id, location: "inventory" }).where(eq(inventoryItems.id, stored.id));
          await tx.insert(gifts).values({ id: `gift_${randomUUID()}`, senderId: actor.id, recipientId: recipient.id, definitionId: item.source, letter: "A little gift for you, my friend." });
          outcome = { ok: true, value: { summary: `Sent ${item.definition.name}.` } };
        }
      }
      else if (!await grantItem(tx, recipient.id, item.definitionId, `gift:${actor.id}`)) outcome = failure("Recipient inventory is full.");
      else { await consume(tx, item); await tx.insert(gifts).values({ id: `gift_${randomUUID()}`, senderId: actor.id, recipientId: recipient.id, definitionId: item.definitionId, letter: "A little gift for you, my friend." }); outcome = { ok: true, value: { summary: `Sent ${item.definition.name}.` } }; }
    }
    await tx.update(actionRequests).set({ status: "completed", receipt: outcome, expiresAt: null }).where(and(eq(actionRequests.actorKind, principal.kind), eq(actionRequests.actorId, actorId), eq(actionRequests.idempotencyKey, idempotencyKey)));
    const cueTypes = { move: "inventory_move", equip: "equip", unequip: "unequip", use: "use_item", craft: "craft", give: "gift" } as const;
    if (outcome.ok) await recordChoreography(tx, actor.id, actor.ownerId, { type: cueTypes[command.action] }, actor.locationArea, actor.locationArea === "home" ? actor.homeRoom : actor.locationSpot);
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
