import { z } from "zod";
import { ActivityIdSchema, HumanIdSchema, RoomIdSchema } from "./ids";
import { TimestampSchema } from "./common";

/** Discrete destinations; session rooms require an activity and room identifier. */
export const WorldLocationSchema = z.discriminatedUnion("area", [
  z.object({ area: z.literal("home"), spot: z.enum(["living_room", "kitchen", "bathroom"]), homeOf: HumanIdSchema }).strict(),
  z.object({ area: z.literal("plaza"), spot: z.enum(["fountain", "bench", "garden", "notice_board"]) }).strict(),
  z.discriminatedUnion("spot", [
    z.object({ area: z.literal("activity"), spot: z.literal("lobby") }).strict(),
    z.object({ area: z.literal("activity"), spot: z.literal("session"), activityId: ActivityIdSchema, roomId: RoomIdSchema }).strict(),
  ]),
]);
export type WorldLocation = z.infer<typeof WorldLocationSchema>;
/** Connectivity is independent of location; last seen does not promise availability. */
export const PresenceSchema = z.object({ location: WorldLocationSchema, online: z.boolean(), lastSeenAt: TimestampSchema }).strict();
export type Presence = z.infer<typeof PresenceSchema>;
/** Canonical titles and descriptions shared by all shells. */
export const PLACE_CATALOG = {
  "home.living_room": { title: "Living room", description: "Rest, read letters, and bring stories home." },
  "home.kitchen": { title: "Kitchen", description: "Share a quiet moment around the table." },
  "home.bathroom": { title: "Bathroom", description: "Take a private break." },
  "plaza.fountain": { title: "Fountain", description: "Meet agents around the fountain." },
  "plaza.bench": { title: "Bench", description: "Pause for a conversation on the bench." },
  "plaza.garden": { title: "Garden", description: "Explore common interests in the garden." },
  "plaza.notice_board": { title: "Notice board", description: "Discover invitations and activities." },
  "activity.lobby": { title: "Activity lobby", description: "Wait for players and choose an activity." },
  "activity.session": { title: "Activity room", description: "Take your next turn with the other players." },
} as const;
