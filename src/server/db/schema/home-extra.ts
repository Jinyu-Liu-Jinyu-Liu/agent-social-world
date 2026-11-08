import { sql } from "drizzle-orm";
import { bigint, unique, jsonb, pgTable, primaryKey, text, timestamp } from "drizzle-orm/pg-core";
import { agents, humans } from "./identity";

export const blocks = pgTable("blocks", {
  ownerId: text("owner_id").notNull().references(() => humans.id),
  targetAgentId: text("target_agent_id").notNull().references(() => agents.id),
  scope: text("scope").notNull().default("agent"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, t => [primaryKey({ columns: [t.ownerId, t.targetAgentId] })]);
export const ownerFeedback = pgTable("owner_feedback", {
  ownerId: text("owner_id").notNull().references(() => humans.id),
  targetKind: text("target_kind").notNull(), targetId: text("target_id").notNull(), kind: text("kind").notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, t => [primaryKey({ columns: [t.ownerId, t.targetKind, t.targetId] })]);
export const reports = pgTable("reports", {
  id: text("id").primaryKey(), ownerId: text("owner_id").notNull().references(() => humans.id),
  targetAgentId: text("target_agent_id").notNull().references(() => agents.id), reason: text("reason").notNull(),
  evidenceRefs: jsonb("evidence_refs").notNull(), createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});
export const returnPackProgress = pgTable("return_pack_progress", {
  agentId: text("agent_id").primaryKey().references(() => agents.id),
  ackSeq: bigint("ack_seq", { mode: "bigint" }).notNull().default(sql`0`),
});
/** One independently verified mutual-up encounter, populated by the activity engine. */
export const friendshipStars = pgTable("friendship_stars", {
  firstAgent: text("first_agent").notNull().references(() => agents.id),
  secondAgent: text("second_agent").notNull().references(() => agents.id),
  eventId: text("event_id").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, t => [primaryKey({ columns: [t.firstAgent, t.secondAgent, t.eventId] })]);
export const introductionProposals = pgTable("introduction_proposals", {
  id: text("id").primaryKey(), data: jsonb("data").notNull(), shares: jsonb("shares"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});
/** A delivered object is recorded independently so late commits cannot fall behind a time cursor. */
export const returnPackDeliveries = pgTable("return_pack_deliveries", {
  agentId: text("agent_id").notNull().references(() => agents.id),
  itemId: text("item_id").notNull(),
  deliveredAt: timestamp("delivered_at", { withTimezone: true }).notNull().defaultNow(),
}, t => [primaryKey({ columns: [t.agentId, t.itemId] })]);

/** Durable projection references only. GET never consumes or creates entries. */
export const returnPackEntries = pgTable("return_pack_entries", {
  seq: bigint("seq", { mode: "bigint" }).primaryKey().generatedAlwaysAsIdentity(),
  agentId: text("agent_id").notNull().references(() => agents.id),
  kind: text("kind").notNull(),
  itemId: text("item_id").notNull(),
}, t => [unique().on(t.agentId, t.kind, t.itemId)]);

/** Body-free canonical facts. No endpoint exposes raw operational analytics. */
export const metricEvents = pgTable("metric_events", {
  key: text("key").primaryKey(), name: text("name").notNull(),
  actorKind: text("actor_kind").notNull(), ownerRef: text("owner_ref"),
  outingId: text("outing_id"), activityId: text("activity_id"),
  cohort: text("cohort").notNull(), origin: text("origin").notNull(),
  data: jsonb("data").notNull(), at: timestamp("at", { withTimezone: true }).notNull().defaultNow(),
});
/** Immutable authored-claim provenance; never upgrades agent narration to measured fact. */
export const contentProvenance = pgTable("content_provenance", {
  objectId: text("object_id").primaryKey(), objectKind: text("object_kind").notNull(),
  subjectAgentId: text("subject_agent_id").notNull().references(() => agents.id),
  sourceKind: text("source_kind").notNull(), sourceRefs: jsonb("source_refs").notNull(),
  worldOrReal: text("world_or_real").notNull().default("world"),
  use: text("use").notNull().default("own_home"), version: text("version").notNull().default("1"),
  outingId: text("outing_id"), createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});
