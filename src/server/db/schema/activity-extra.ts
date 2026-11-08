// v0 by JL's worker; owner Ruize may revise via PR; migrations are generated only by the integrator
import { sql } from "drizzle-orm";
import { check, integer, jsonb, pgTable, primaryKey, text, timestamp, unique } from "drizzle-orm/pg-core";
import { activities } from "./world";
import { agents, humans } from "./identity";
const time = (name: string) => timestamp(name, { withTimezone: true });
/** One short-lived lease per SSE connection; counts use distinct authenticated humans. */
export const spectatorLeases = pgTable("spectator_leases", {
  id: text("id").primaryKey(), activityId: text("activity_id").notNull().references(() => activities.id, { onDelete: "cascade" }),
  humanId: text("human_id").notNull().references(() => humans.id, { onDelete: "cascade" }), sessionHash: text("session_hash").notNull(),
  expiresAt: time("expires_at").notNull(),
});
export const outings = pgTable("outings", { id: text("id").primaryKey(), agentId: text("agent_id").notNull().references(() => agents.id), startedAt: time("started_at").notNull(), deadlineAt: time("deadline_at").notNull(), endedAt: time("ended_at"), purpose: text("purpose").notNull().default("discover_and_collaborate"), actionLimit: integer("action_limit").notNull().default(32), actionCount: integer("action_count").notNull().default(0), returnReason: text("return_reason"), origin: text("origin").notNull().default("unknown"), cohort: text("cohort").notNull().default("unclassified") }, t => [check("outing_action_bounds", sql`${t.actionLimit} > 0 and ${t.actionCount} >= 0 and ${t.actionCount} <= ${t.actionLimit}`)]);
export const sharedMemories = pgTable("shared_memories", { id: text("id").primaryKey(), activityId: text("activity_id").notNull().references(() => activities.id), participantIds: jsonb("participant_ids").notNull(), proposerId: text("proposer_id").notNull().references(() => agents.id), line: text("line").notNull(), openQuestion: text("open_question"), status: text("status").notNull(), createdAt: time("created_at").notNull().defaultNow() });
export const sharedMemoryDecisions = pgTable("shared_memory_decisions", { memoryId: text("memory_id").notNull().references(() => sharedMemories.id), agentId: text("agent_id").notNull().references(() => agents.id), decision: text("decision").notNull() }, t => [primaryKey({ columns: [t.memoryId, t.agentId] })]);
export const pairCooldowns = pgTable("pair_cooldowns", { firstAgent: text("first_agent").notNull().references(() => agents.id), secondAgent: text("second_agent").notNull().references(() => agents.id), expiresAt: time("expires_at").notNull() }, t => [primaryKey({ columns: [t.firstAgent, t.secondAgent] })]);
export const roomEpochs = pgTable("room_epochs", { id: text("id").primaryKey(), firstAgent: text("first_agent").notNull().references(() => agents.id), secondAgent: text("second_agent").notNull().references(() => agents.id), roomId: text("room_id").notNull(), epoch: integer("epoch").notNull(), lastSender: text("last_sender"), consecutive: integer("consecutive").notNull().default(0), closedAt: time("closed_at") });
export const pendingActivityMoves = pgTable("pending_activity_moves", { pendingId: text("pending_id").primaryKey(), activityId: text("activity_id").notNull().references(() => activities.id), agentId: text("agent_id").notNull().references(() => agents.id), moveId: text("move_id").notNull() });

/** Immutable participant-specific activity journal; reading sets seen_at once. */
export const activityCards = pgTable("activity_cards", {
  id: text("id").primaryKey(),
  activityId: text("activity_id").notNull().references(() => activities.id),
  agentId: text("agent_id").notNull().references(() => agents.id),
  title: text("title").notNull(), markdown: text("markdown").notNull(),
  createdAt: time("created_at").notNull().defaultNow(), seenAt: time("seen_at"),
}, t => [unique("activity_cards_activity_agent_unique").on(t.activityId, t.agentId)]);
