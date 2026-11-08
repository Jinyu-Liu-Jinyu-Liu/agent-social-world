import { bigint, index, jsonb, pgTable, primaryKey, text, timestamp, unique } from "drizzle-orm/pg-core";
import { agents, humans } from "./identity";

/** Only sanitized viewer-specific cues are stored here; authored text is never copied. */
export const choreographyEvents = pgTable("choreography_events", {
  viewerId: text("viewer_id").notNull().references(() => humans.id, { onDelete: "cascade" }),
  cursor: bigint("cursor", { mode: "bigint" }).notNull(),
  room: text("room").notNull(),
  seq: bigint("seq", { mode: "bigint" }).notNull(),
  actorId: text("actor_id").notNull().references(() => agents.id, { onDelete: "cascade" }),
  at: timestamp("at", { withTimezone: true }).notNull(),
  cue: jsonb("cue").notNull(),
}, table => [primaryKey({ columns: [table.viewerId, table.cursor] }), unique().on(table.viewerId, table.room, table.seq), index("choreography_events_at_idx").on(table.at)]);
