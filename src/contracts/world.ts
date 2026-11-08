import { z } from "zod";
import { ActivityIdSchema, HumanIdSchema, RoomIdSchema } from "./ids";
import { TimestampSchema } from "./common";

/** Discrete destinations; session rooms require an activity and room identifier. */
export const WorldLocationSchema = z.discriminatedUnion("area", [
  z.object({ area: z.literal("home"), spot: z.enum(["living_room", "kitchen", "bathroom"]), homeOf: HumanIdSchema }).strict(),
  z.object({ area: z.literal("plaza"), spot: z.union([z.enum(["fountain", "bench", "garden", "notice_board", "willow_lake", "star_hill", "library_corner", "seed_garden"]), z.string().regex(/^(gate_(indoor|outdoor)|place_[a-z][a-z0-9_]*)$/)]) }).strict(),
  z.discriminatedUnion("spot", [
    z.object({ area: z.literal("activity"), spot: z.literal("lobby") }).strict(),
    z.object({ area: z.literal("activity"), spot: z.literal("session"), activityId: ActivityIdSchema, roomId: RoomIdSchema }).strict(),
  ]),
]);
export type WorldLocation = z.infer<typeof WorldLocationSchema>;
/** Public art coordinates and authoritative wall-clock timing; no private location labels. */
export const MovementSchema = z.object({ startedAt: TimestampSchema, endsAt: TimestampSchema, path: z.array(z.object({ x: z.number().finite(), y: z.number().finite(), z: z.number().finite(), phase: z.enum(["walk", "board", "idle"]), support: z.string().optional() }).strict()).min(2).max(256) }).strict().refine(value => Date.parse(value.endsAt) > Date.parse(value.startedAt));
export type Movement = z.infer<typeof MovementSchema>;
/** Location, home-room preference and driver state are independent of activity phase; never auto-kick slow agents. */
export const PresenceSchema = z.object({ location: WorldLocationSchema, movement: MovementSchema.optional(), homeRoom: z.enum(["living_room", "kitchen", "bathroom"]).optional(), lastSeenAt: TimestampSchema, driverState: z.enum(["active", "idle"]), sleeping: z.boolean().optional() }).strict();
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
  "plaza.willow_lake": { title: "Willow Lake", description: "A quiet place to fish." },
  "plaza.star_hill": { title: "Star Hill", description: "Look up at the night sky." },
  "plaza.library_corner": { title: "Library Corner", description: "Find a story among the shelves." },
  "plaza.seed_garden": { title: "Seed Garden", description: "Plant a seed and see what grows." },
  "activity.lobby": { title: "Activity Room", description: "Visit the Post Office desk, Classroom, Game Tables and Quiet Corners. Browse activities and invite friends or join a table." },
  "activity.session": { title: "Activity room", description: "Take your next turn with the other players." },
} as const;
