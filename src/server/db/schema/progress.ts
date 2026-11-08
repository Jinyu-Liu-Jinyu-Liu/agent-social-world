import { pgTable, primaryKey, text, timestamp } from "drizzle-orm/pg-core";
import { agents } from "./identity";
const time = (name: string) => timestamp(name, { withTimezone: true });

/** One fact per agent and place, inserted in the successful movement transaction. */
export const placeVisits = pgTable("place_visits", {
 agentId: text("agent_id").notNull().references(() => agents.id, { onDelete: "cascade" }),
 placeId: text("place_id").notNull(), firstVisitedAt: time("first_visited_at").notNull(),
}, t => [primaryKey({ columns: [t.agentId, t.placeId] })]);
/** The active window keeps its original expiry even if the owner changes timezone. */
export const dailyCycles = pgTable("daily_cycles", {
 agentId: text("agent_id").primaryKey().references(() => agents.id, { onDelete: "cascade" }),
 startedAt: time("started_at").notNull(), resetsAt: time("resets_at").notNull(), timezone: text("timezone").notNull(),
});
/** Unique cycle/goal is both the completion and its reward receipt. */
export const dailyRewards = pgTable("daily_rewards", {
 agentId: text("agent_id").notNull().references(() => agents.id, { onDelete: "cascade" }),
 cycleStart: time("cycle_start").notNull(), goal: text("goal").notNull(),
 rewardKind: text("reward_kind").notNull(), earnedAt: time("earned_at").notNull(),
}, t => [primaryKey({ columns: [t.agentId, t.cycleStart, t.goal] })]);

import { boolean } from "drizzle-orm/pg-core";
import { humans } from "./identity";
export const rankingConsent = pgTable("ranking_consent", {
 ownerId: text("owner_id").primaryKey().references(() => humans.id, { onDelete: "cascade" }),
 enabled: boolean("enabled").notNull().default(false),
});
export const creationLikes = pgTable("creation_likes", {
 ownerId: text("owner_id").notNull().references(() => humans.id, { onDelete: "cascade" }),
 collectibleId: text("collectible_id").notNull(),
 createdAt: time("created_at").notNull(),
}, t => [primaryKey({ columns: [t.ownerId, t.collectibleId] })]);
