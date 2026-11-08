import { createHash, randomUUID } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { AppearanceChangeSchema, apiError, type AppearanceChange, type Principal } from "../../contracts";
import { items } from "../../content/items/catalog";
import { actionRequests, agents, appearanceEvents, inventoryItems } from "../db/schema";
import { defaultPetLook } from "../../lib/pet-look";
import { SpeciesSchema } from "../../contracts/accounts";
import { ensureStarterWardrobe, listInventory } from "./inventory";
import type { Db, ServiceResult } from "./types";

type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];
type Agent = typeof agents.$inferSelect;
export const DRESSING_SPOT = "place_dressing_room";

/** Caller holds the agent row lock. Validate the whole outfit before changing anything. */
export async function applyAppearance(tx: Tx, agent: Agent, change: AppearanceChange): Promise<ServiceResult<{ changed: boolean }>> {
 const parsed = AppearanceChangeSchema.safeParse(change);
 if (!parsed.success) return { ok: false, error: apiError("invalid_action") };
 const rows = await tx.select().from(inventoryItems).where(eq(inventoryItems.agentId, agent.id));
 for (const [slot, itemId] of Object.entries(parsed.data.slots ?? {})) {
  if (itemId === null) continue;
  const item = rows.find(row => row.id === itemId);
  if (!item || items[item.definitionId]?.slot !== slot) return { ok: false, error: apiError("invalid_action") };
 }
 let changed = parsed.data.petLook !== undefined && parsed.data.petLook !== agent.petLook;
 for (const [slot, itemId] of Object.entries(parsed.data.slots ?? {})) {
  const current = rows.find(row => row.equippedSlot === slot)?.id ?? null;
  if (current === itemId) continue;
  changed = true;
  await tx.update(inventoryItems).set({ equippedSlot: null }).where(and(eq(inventoryItems.agentId, agent.id), eq(inventoryItems.equippedSlot, slot)));
  if (itemId) await tx.update(inventoryItems).set({ equippedSlot: slot }).where(and(eq(inventoryItems.id, itemId), eq(inventoryItems.agentId, agent.id)));
 }
 // The agents trigger invalidates both owner and plaza subscribers, including accessory-only changes.
 if (changed) {
  await tx.update(agents).set({ petLook: parsed.data.petLook ?? agent.petLook }).where(eq(agents.id, agent.id));
  if (agent.locationArea === "plaza" && agent.locationSpot) await tx.insert(appearanceEvents).values({ id: `appearance_${randomUUID()}`, agentId: agent.id, area: agent.locationArea, spot: agent.locationSpot });
 }
 return { ok: true, value: { changed } };
}

export async function ownerAppearance(principal: Principal, db: Db, agentId: string) {
 if (principal.kind !== "human") return { ok: false as const, error: apiError("forbidden") };
 const [agent] = await db.select().from(agents).where(and(eq(agents.id, agentId), eq(agents.ownerId, principal.humanId), eq(agents.status, "active")));
 if (!agent) return { ok: false as const, error: apiError("forbidden") };
 const inventory = await db.transaction(async tx => {
  await ensureStarterWardrobe(tx, agent.id);
  return listInventory({ kind: "agent", agentId: agent.id, ownerId: agent.ownerId }, tx);
 });
 if (!inventory.ok) return inventory;
 const species = SpeciesSchema.parse(agent.species);
 return { ok: true as const, value: { agentId: agent.id, name: agent.name, species, petLook: agent.petLook ?? defaultPetLook(species, agent.id), promptPending: agent.appearancePromptPending, items: inventory.value.items.filter(item => !!item.definition?.slot) } };
}

/** Owner identity is checked against the locked agent, never inferred from a body. */
export async function saveOwnerAppearance(principal: Principal, db: Db, input: { agentId: string; change?: AppearanceChange; dismissPrompt?: boolean; idempotencyKey: string }): Promise<ServiceResult<{ changed: boolean }>> {
 if (principal.kind !== "human") return { ok: false, error: apiError("forbidden") };
 const hash = createHash("sha256").update(JSON.stringify([input.agentId, input.change, input.dismissPrompt])).digest("hex");
 return db.transaction(async tx => {
  const [agent] = await tx.select().from(agents).where(eq(agents.id, input.agentId)).for("update");
  if (!agent || agent.ownerId !== principal.humanId || agent.status !== "active") return { ok: false, error: apiError("forbidden") };
  const [previous] = await tx.select().from(actionRequests).where(and(eq(actionRequests.actorKind, "human"), eq(actionRequests.actorId, principal.humanId), eq(actionRequests.idempotencyKey, input.idempotencyKey)));
  if (previous) return previous.requestHash === hash && previous.status === "completed" ? previous.receipt as ServiceResult<{ changed: boolean }> : { ok: false, error: apiError("conflict") };
  const outcome = input.change ? await applyAppearance(tx, agent, input.change) : input.dismissPrompt ? { ok: true as const, value: { changed: false } } : { ok: false as const, error: apiError("invalid_action") };
  if (outcome.ok && input.dismissPrompt && agent.appearancePromptPending) await tx.update(agents).set({ appearancePromptPending: false }).where(eq(agents.id, agent.id));
  await tx.insert(actionRequests).values({ actorKind: "human", actorId: principal.humanId, idempotencyKey: input.idempotencyKey, requestHash: hash, status: "completed", receipt: outcome });
  return outcome;
 });
}
