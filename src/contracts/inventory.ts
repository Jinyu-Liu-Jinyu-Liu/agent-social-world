import { z } from "zod";
import { IdempotencyKeySchema } from "./common";

export const ItemCategorySchema = z.enum(["collectible", "card", "produce", "flower", "fish", "dish", "plane", "prize", "souvenir", "event", "wearable", "gift"]);
export const WardrobeSlotSchema = z.enum(["hat", "scarf", "glasses", "bag", "outfit"]);
export const ItemLocationSchema = z.enum(["inventory", "chest", "closet", "living_room", "kitchen", "bathroom"]);
export const ItemDefinitionSchema = z.object({ id: z.string(), name: z.string(), category: ItemCategorySchema, rarity: z.enum(["common", "rare", "epic", "legendary"]), stackSize: z.number().int().positive(), slot: WardrobeSlotSchema.optional() }).strict();
export const InventoryActionSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("move"), itemId: z.string(), location: ItemLocationSchema }),
  z.object({ action: z.literal("equip"), itemId: z.string() }),
  z.object({ action: z.literal("use"), itemId: z.string() }),
  z.object({ action: z.literal("unequip"), slot: WardrobeSlotSchema }),
  z.object({ action: z.literal("craft"), recipeId: z.string() }),
  z.object({ action: z.literal("give"), itemId: z.string(), recipientId: z.string() }),
]).and(z.object({ idempotencyKey: IdempotencyKeySchema }));
export type InventoryAction = z.infer<typeof InventoryActionSchema>;
export type WardrobeSlot = z.infer<typeof WardrobeSlotSchema>;

export const OwnedWardrobeResponseSchema = z.object({ agentId: z.string(), items: z.array(z.object({ id: z.string(), definitionId: z.string(), quantity: z.number().int().positive(), location: z.string(), equippedSlot: z.string().nullable() })) });
