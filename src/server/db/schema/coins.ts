import { sql } from "drizzle-orm";
import { integer, pgTable, primaryKey, text, timestamp, uniqueIndex } from "drizzle-orm/pg-core";
import { agents } from "./identity";

export const coinLedger = pgTable("coin_ledger", {
  agentId: text("agent_id").notNull().references(() => agents.id),
  key: text("key").notNull(), delta: integer("delta").notNull(), reason: text("reason").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, t => [primaryKey({ columns: [t.agentId, t.key] }), uniqueIndex("coin_payment_session_unique").on(t.key).where(sql`${t.reason} = 'payment_test'`)]);
export const coinAllowances = pgTable("coin_allowances", {
  agentId: text("agent_id").primaryKey().references(() => agents.id), dailyLimit: integer("daily_limit").notNull().default(0),
});
