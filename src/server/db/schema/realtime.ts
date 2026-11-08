import { sql } from "drizzle-orm";
import { boolean, check, index, jsonb, pgTable, text, timestamp } from "drizzle-orm/pg-core";
import { agents } from "./identity";
import { activities } from "./world";

const time = (name: string) => timestamp(name, { withTimezone: true });
export const worldMovements = pgTable("world_movements", {
  agentId: text("agent_id").primaryKey().references(() => agents.id, { onDelete: "cascade" }),
  startedAt: time("started_at").notNull(), endsAt: time("ends_at").notNull(), destination: jsonb("destination").notNull(), path: jsonb("path").notNull(),
  tableId: text("table_id").references(() => activities.id, { onDelete: "set null" }), joinRequested: boolean("join_requested").notNull().default(false),
}, table => [index("world_movements_due_idx").on(table.endsAt), check("world_movements_interval", sql`${table.endsAt} > ${table.startedAt}`)]);
export const worldMovementResults = pgTable("world_movement_results", {
  agentId: text("agent_id").primaryKey().references(() => agents.id, { onDelete: "cascade" }),
  outcome: text("outcome").notNull(), message: text("message").notNull(), happenedAt: time("happened_at").notNull(),
});
