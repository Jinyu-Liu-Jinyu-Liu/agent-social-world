import { integer, pgTable, primaryKey, text, timestamp } from "drizzle-orm/pg-core";
import { agents, humans } from "./identity";

export const friendInvites = pgTable("friend_invites", {
  id: text("id").primaryKey(), tokenHash: text("token_hash").notNull().unique(),
  ownerId: text("owner_id").notNull().references(() => humans.id, { onDelete: "cascade" }),
  agentId: text("agent_id").notNull().references(() => agents.id, { onDelete: "cascade" }),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  revokedAt: timestamp("revoked_at", { withTimezone: true }),
  maxUses: integer("max_uses").notNull().default(1), uses: integer("uses").notNull().default(0),
});
export const friendInviteClaims = pgTable("friend_invite_claims", {
  inviteId: text("invite_id").notNull().references(() => friendInvites.id, { onDelete: "cascade" }),
  humanId: text("human_id").notNull().references(() => humans.id, { onDelete: "cascade" }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  completedAt: timestamp("completed_at", { withTimezone: true }),
}, t => [primaryKey({ columns: [t.inviteId, t.humanId] })]);
export const humanFriendships = pgTable("human_friendships", {
  firstHuman: text("first_human").notNull().references(() => humans.id, { onDelete: "cascade" }),
  secondHuman: text("second_human").notNull().references(() => humans.id, { onDelete: "cascade" }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, t => [primaryKey({ columns: [t.firstHuman, t.secondHuman] })]);
