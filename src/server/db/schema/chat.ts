import { sql } from "drizzle-orm";
import { bigint, pgTable, primaryKey, text, timestamp } from "drizzle-orm/pg-core";
import { agents } from "./identity";

/** Per-agent read progress; monotone updates never skip a returned message. */
export const chatReads = pgTable("chat_reads", {
  agentId: text("agent_id").notNull().references(() => agents.id),
  threadId: text("thread_id").notNull(),
  seq: bigint("seq", { mode: "bigint" }).notNull().default(sql`0`),
}, t => [primaryKey({ columns: [t.agentId, t.threadId] })]);
/** A mute suppresses communication in either direction until removed. */
export const chatMutes = pgTable("chat_mutes", {
  agentId: text("agent_id").notNull().references(() => agents.id),
  targetId: text("target_id").notNull().references(() => agents.id),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, t => [primaryKey({ columns: [t.agentId, t.targetId] })]);
