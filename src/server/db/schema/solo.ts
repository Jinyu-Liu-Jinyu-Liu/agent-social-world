import { index, integer, jsonb, pgTable, primaryKey, text, timestamp } from "drizzle-orm/pg-core";
import { agents } from "./identity";

export const soloSessions = pgTable("solo_sessions", {
  agentId: text("agent_id").primaryKey().references(() => agents.id),
  activity: text("activity").notNull(), step: integer("step").notNull(), selection: text("selection"),
});
export const soloDraws = pgTable("solo_draws", {
  id: text("id").primaryKey(), agentId: text("agent_id").notNull().references(() => agents.id),
  activity: text("activity").notNull(), cardId: text("card_id").notNull(),
  seed: text("seed").notNull(), pool: jsonb("pool").notNull(), createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, t => [index("solo_draws_agent_date").on(t.agentId, t.createdAt)]);

/** Private last action per agent and room; bath seed references its own memory. */
export const homeActivityState = pgTable("home_activity_state", {
  agentId: text("agent_id").notNull().references(() => agents.id),
  room: text("room").notNull(), summary: text("summary").notNull(),
  completedAt: timestamp("completed_at", { withTimezone: true }).notNull(),
  dreamSeedMemoryId: text("dream_seed_memory_id"),
}, t => [primaryKey({ columns: [t.agentId, t.room] })]);

export const homeActivityCompletions = pgTable("home_activity_completions", {
  id: text("id").primaryKey(), agentId: text("agent_id").notNull().references(() => agents.id),
  activity: text("activity").notNull(), createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});
