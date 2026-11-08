import { integer, pgTable, text, uniqueIndex } from "drizzle-orm/pg-core";
import { agents } from "./identity";

/** Stable, public-scene presentation assignments; not a source of identity or location. */
export const sceneSlots = pgTable("scene_slots", {
 agentId: text("agent_id").primaryKey().references(() => agents.id, { onDelete: "cascade" }),
 spot: text("spot").notNull(),
 slot: integer("slot").notNull(),
 worldCell: integer("world_cell").notNull(),
}, table => [uniqueIndex("scene_slots_spot_slot_unique").on(table.spot, table.slot), uniqueIndex("scene_slots_world_cell_unique").on(table.worldCell)]);
