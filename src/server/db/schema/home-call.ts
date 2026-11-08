import { pgTable, text, timestamp } from "drizzle-orm/pg-core";
import { humans } from "./identity";
import { rooms } from "./world";
/** A transport-independent text call; no audio or provider credentials are stored. */
export const homeCalls = pgTable("home_calls", {
 roomId: text("room_id").primaryKey().references(() => rooms.id),
 ownerId: text("owner_id").notNull().references(() => humans.id),
 groupRoomId: text("group_room_id").references(() => rooms.id),
 lastActivityAt: timestamp("last_activity_at", { withTimezone: true }).notNull().defaultNow(),
});
