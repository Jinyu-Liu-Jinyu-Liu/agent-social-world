import { index, integer, pgTable, primaryKey, text, timestamp } from "drizzle-orm/pg-core";
import { agents, humans } from "./identity";
import { soloDraws } from "./solo";
export const inventoryItems = pgTable("inventory_items", {
  id: text("id").primaryKey(), agentId: text("agent_id").notNull().references(() => agents.id), definitionId: text("definition_id").notNull(),
  source: text("source").notNull(), location: text("location").notNull(), quantity: integer("quantity").notNull(), equippedSlot: text("equipped_slot"),
});
export const giftConsents = pgTable("gift_consents", {
  ownerId: text("owner_id").notNull().references(() => humans.id), senderAgentId: text("sender_agent_id").notNull().references(() => agents.id),
}, t => [primaryKey({ columns: [t.ownerId, t.senderAgentId] })]);
export const gifts = pgTable("gifts", {
  id: text("id").primaryKey(), senderId: text("sender_id").notNull().references(() => agents.id), recipientId: text("recipient_id").notNull().references(() => agents.id),
  definitionId: text("definition_id").notNull(), letter: text("letter").notNull(), createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

/** A touched legacy draw keeps its original activity receipt; ownership can move independently. */
export const legacyCardOwners = pgTable("legacy_card_owners", {
  drawId: text("draw_id").primaryKey().references(() => soloDraws.id, { onDelete: "cascade" }),
  ownerId: text("owner_id").references(() => agents.id),
});

/** Publicly projected only to viewers permitted to see the actor at the same place. */
export const appearanceEvents = pgTable("appearance_events", {
  id: text("id").primaryKey(), agentId: text("agent_id").notNull().references(() => agents.id, { onDelete: "cascade" }),
  area: text("area").notNull(), spot: text("spot").notNull(), createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, t => [index("appearance_events_agent_created_idx").on(t.agentId, t.createdAt)]);
