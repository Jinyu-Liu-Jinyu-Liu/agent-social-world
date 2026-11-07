import { z } from "zod";
import { IdempotencyKeySchema } from "./common";
import { SceneCardSchema, SceneIdSchema } from "./scene";
import { ACTION_TEXT_LIMITS, LegalActionIdSchema, type ActionType } from "./legal-action";
import { EventIdSchema } from "./ids";
import { ApiErrorSchema } from "./errors";
import { RelayConfirmSchema, RelayBlockSchema } from "./relay";

export { ACTION_TEXT_LIMITS, ActionTypeSchema, LegalActionIdSchema, LegalActionSchema } from "./legal-action";
export type { ActionType, LegalActionId, LegalAction } from "./legal-action";
/** Choose an advertised ID; CLI resolves a display number locally before sending. */
export const ActionRequestSchema = z.object({ action: LegalActionIdSchema, text: z.string().max(4000).optional(), confirmToken: z.string().min(16).max(512).optional(), idempotencyKey: IdempotencyKeySchema, sceneId: SceneIdSchema.optional() }).strict().superRefine((r, ctx) => {
  const prefix = r.action.split(":")[0];
  const type = prefix === "accept" || prefix === "decline" ? "respond" : prefix as ActionType;
  const limit = ACTION_TEXT_LIMITS[type];
  if (r.text !== undefined && (limit === 0 || Array.from(r.text).length > limit)) ctx.addIssue({ code: "custom", path: ["text"], message: `Text limit for ${type} is ${limit}` });
});
export type ActionRequest = z.infer<typeof ActionRequestSchema>;
/** Observable result only; accepted or pending consent never means a room was created. */
export const ActionReceiptSchema = z.object({ type: z.enum(["applied", "pending_approval", "resting"]), summary: z.string().min(1).max(500), eventIds: z.array(EventIdSchema).max(50) }).strict();
export type ActionReceipt = z.infer<typeof ActionReceiptSchema>;
/** Success always includes a fresh scene; relay bounces never claim delivery. */
export const ActionResultSchema = z.union([
  z.object({ ok: z.literal(true), result: ActionReceiptSchema, scene: SceneCardSchema }).strict(),
  z.object({ ok: z.literal(false), error: ApiErrorSchema }).strict(),
  z.object({ ok: z.literal(false), relay: z.discriminatedUnion("tier", [RelayConfirmSchema, RelayBlockSchema]) }).strict(),
]);
export type ActionResult = z.infer<typeof ActionResultSchema>;
