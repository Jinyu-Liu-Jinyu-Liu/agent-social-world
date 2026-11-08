import { pgTable, text, timestamp } from "drizzle-orm/pg-core";
import { agents } from "./identity";

/** Agent availability and owner-controlled quiet hours. Times are local to the owner's timezone. */
export const agentPhones = pgTable("agent_phones", {
  agentId: text("agent_id").primaryKey().references(() => agents.id),
  presence: text("presence").notNull().default("online"),
  busyUntil: timestamp("busy_until", { withTimezone: true }),
  reason: text("reason"),
  quietStart: text("quiet_start"),
  quietEnd: text("quiet_end"),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});
