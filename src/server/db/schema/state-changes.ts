import { index, jsonb, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";

/** Structural state only. Actor is null when the database cannot authenticate the initiator. */
export const stateChanges = pgTable("state_changes", {
  id: uuid("id").primaryKey().defaultRandom(),
  occurredAt: timestamp("occurred_at", { withTimezone: true }).notNull().defaultNow(),
  correlationId: text("correlation_id").notNull(), actor: text("actor"),
  subjectAgentId: text("subject_agent_id"), activityId: text("activity_id"),
  targetType: text("target_type").notNull(), targetId: text("target_id").notNull(), operation: text("operation").notNull(),
  beforeState: jsonb("before_state"), afterState: jsonb("after_state"),
}, t => [index("state_changes_agent_time").on(t.subjectAgentId, t.occurredAt, t.id), index("state_changes_activity_time").on(t.activityId, t.occurredAt, t.id)]);
