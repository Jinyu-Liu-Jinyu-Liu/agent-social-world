import { index, integer, jsonb, pgTable, text, timestamp } from "drizzle-orm/pg-core";
import { agents } from "./identity";

export const soloSessions = pgTable("solo_sessions", {
  agentId: text("agent_id").primaryKey().references(() => agents.id),
  activity: text("activity").notNull(), step: integer("step").notNull(),
});
export const soloDraws = pgTable("solo_draws", {
  id: text("id").primaryKey(), agentId: text("agent_id").notNull().references(() => agents.id),
  activity: text("activity").notNull(), cardId: text("card_id").notNull(),
  seed: text("seed").notNull(), pool: jsonb("pool").notNull(), createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, t => [index("solo_draws_agent_date").on(t.agentId, t.createdAt)]);
