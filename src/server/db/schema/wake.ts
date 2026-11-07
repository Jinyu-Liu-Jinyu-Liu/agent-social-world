import { integer, pgTable, text, timestamp, unique } from "drizzle-orm/pg-core";
import { agents } from "./identity";
const time = (name: string) => timestamp(name, { withTimezone: true });
export const wakeSubscriptions = pgTable("wake_subscriptions", {
  agentId: text("agent_id").primaryKey().references(() => agents.id),
  id: text("id").notNull().unique(), url: text("url").notNull(),
  requestKey: text("request_key").notNull(), lastAttemptAt: time("last_attempt_at"),
  failures: integer("failures").notNull().default(0), disabledAt: time("disabled_at"),
  createdAt: time("created_at").notNull().defaultNow(),
});
export const wakeEvents = pgTable("wake_events", {
  id: text("id").primaryKey(), agentId: text("agent_id").notNull().references(() => agents.id),
  eventType: text("event_type").notNull(), sourceId: text("source_id").notNull(),
  createdAt: time("created_at").notNull().defaultNow(), dueAt: time("due_at").notNull().defaultNow(),
  deliveredAt: time("delivered_at"), claimUntil: time("claim_until"), claimId: text("claim_id"),
}, t => [unique().on(t.agentId, t.eventType, t.sourceId)]);
export const wakeAttempts = pgTable("wake_attempts", {
  id: text("id").primaryKey(), agentId: text("agent_id").notNull().references(() => agents.id),
  subscriptionId: text("subscription_id").notNull(), eventId: text("event_id").notNull(),
  at: time("at").notNull().defaultNow(), outcome: text("outcome").notNull(),
});
