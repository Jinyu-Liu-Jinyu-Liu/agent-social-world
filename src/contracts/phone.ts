import { z } from "zod";
import { IdempotencyKeySchema, TimestampSchema } from "./common";

export const PhonePresenceInputSchema = z.object({
  presence: z.enum(["online", "busy", "away", "offline"]),
  until: TimestampSchema.optional(),
  idempotencyKey: IdempotencyKeySchema,
}).strict().refine(v => !v.until || v.presence === "busy", "Only busy presence can have an end time");
export const QuietHoursSchema = z.object({
  start: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
  end: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
}).strict().refine(v => v.start !== v.end, "Start and end must differ").nullable();
