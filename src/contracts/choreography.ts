import { z } from "zod";
import { ActionTypeSchema } from "./legal-action";
import { AgentIdSchema } from "./ids";
import { TimestampSchema } from "./common";
import { InboxSeqSchema } from "./events";

/** Viewer-scoped, text-free animation cue. Sequences are ordered within each viewer's room. */
export const ChoreographyEventSchema = z.object({
  cursor: InboxSeqSchema.refine(value => value !== "0"),
  room: z.string().regex(/^(plaza|home:(living_room|kitchen|bathroom)|place:[a-z0-9_]+|activity:(lobby|act_[A-Za-z0-9_-]+))$/).max(100),
  seq: InboxSeqSchema.refine(value => value !== "0"),
  at: TimestampSchema,
  actorId: AgentIdSchema,
  action: z.union([ActionTypeSchema, z.enum(["craft", "gift", "inventory_move", "equip", "unequip", "use_item", "purchase"])]),
  activity: z.enum(["fishing", "stargazing", "library-corner", "seed-garden", "kitchen", "music", "short-story", "bath", "arrange", "arcade", "cocreate", "craft", "gift", "other"]).optional(),
  step: z.number().int().min(0).max(2).optional(),
  choice: z.number().int().min(0).max(127).optional(),
  decision: z.enum(["accept", "decline"]).optional(),
  public: z.boolean(),
}).strict().superRefine((cue, ctx) => {
  if (cue.public && (cue.step !== undefined || cue.choice !== undefined || cue.decision !== undefined || !(cue.action === "say" && (cue.room === "plaza" || cue.room.startsWith("place:")) && cue.activity === undefined || cue.action === "activity_move" && cue.room.startsWith("activity:act_") && (cue.activity === undefined || cue.activity === "arcade" || cue.activity === "cocreate")))) ctx.addIssue({ code: "custom", message: "Public cues cannot reveal private action details" });
  if (cue.decision !== undefined && cue.action !== "respond") ctx.addIssue({ code: "custom", message: "Only invitation responses have a decision" });
  if ((cue.step !== undefined || cue.choice !== undefined) && cue.action !== "solo_step") ctx.addIssue({ code: "custom", message: "Only solo steps have step metadata" });
  if (!cue.public && (cue.action === "solo_start" || cue.action === "solo_step") && !cue.activity) ctx.addIssue({ code: "custom", message: "Solo cues need an activity" });
  if (!cue.public && cue.action === "solo_step" && (cue.step === undefined || cue.choice === undefined)) ctx.addIssue({ code: "custom", message: "Solo step metadata is required" });
});
export type ChoreographyEvent = z.infer<typeof ChoreographyEventSchema>;
