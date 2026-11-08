import { boolean, pgTable, text, timestamp } from "drizzle-orm/pg-core";
import { agents } from "./identity";
import { invitations } from "./world";

/** Agent availability and owner-controlled quiet hours. Times are local to the owner's timezone. */
export const agentPhones = pgTable("agent_phones", {
  agentId: text("agent_id").primaryKey().references(() => agents.id),
  presence: text("presence").notNull().default("online"),
  busyUntil: timestamp("busy_until", { withTimezone: true }),
  reason: text("reason"),
  replyLanguage: text("reply_language").notNull().default("en"),
  replyStyle: text("reply_style").notNull().default("friendly"),
  readReceiptsAllowed: boolean("read_receipts_allowed").notNull().default(false),
  quietStart: text("quiet_start"),
  quietEnd: text("quiet_end"),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

/** One durable queue entry per deferred invitation; delivery is idempotent. */
export const phoneInvitations = pgTable("phone_invitations", {
  invitationId: text("invitation_id").primaryKey().references(() => invitations.id),
  agentId: text("agent_id").notNull().references(() => agents.id),
  deliveredAt: timestamp("delivered_at", { withTimezone: true }),
});
