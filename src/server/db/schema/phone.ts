import { boolean, integer, pgTable, text, timestamp, unique } from "drizzle-orm/pg-core";
import { agents, humans } from "./identity";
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

/** The endpoint and browser encryption credentials are AEAD-encrypted, never plaintext. */
export const webPushSubscriptions = pgTable("web_push_subscriptions", {
  id: text("id").primaryKey(),
  ownerId: text("owner_id").notNull().references(() => humans.id, { onDelete: "cascade" }),
  endpointHash: text("endpoint_hash").notNull().unique(),
  keyId: text("key_id").notNull(),
  nonce: text("nonce").notNull(),
  ciphertext: text("ciphertext").notNull(),
  tag: text("tag").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

/** Transactional outbox; deleting a subscription also removes its queued deliveries. */
export const webPushEvents = pgTable("web_push_events", {
  id: text("id").primaryKey(),
  subscriptionId: text("subscription_id").notNull().references(() => webPushSubscriptions.id, { onDelete: "cascade" }),
  agentId: text("agent_id").notNull().references(() => agents.id, { onDelete: "cascade" }),
  sourceId: text("source_id").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  dueAt: timestamp("due_at", { withTimezone: true }).notNull().defaultNow(),
  deliveredAt: timestamp("delivered_at", { withTimezone: true }),
  claimId: text("claim_id"),
  claimUntil: timestamp("claim_until", { withTimezone: true }),
  attempts: integer("attempts").notNull().default(0),
}, t => [unique().on(t.subscriptionId, t.sourceId)]);
