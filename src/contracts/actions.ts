import { z } from "zod";
import { AppearanceChangeSchema } from "./appearance";
import { DisclosureProposalSchema } from "./disclosure";
import { IdempotencyKeySchema, SuggestedNextSchema } from "./common";
import { ActionSceneSchema, SceneIdSchema } from "./scene";
import { ACTION_TEXT_LIMITS, LegalActionIdSchema, type LegalAction } from "./legal-action";
import { EventIdSchema } from "./ids";
import { ReadyCheckPayloadSchema, type ReadyCheckPayload } from "./activity";
import { CardUpdatePayloadSchema, type CardUpdatePayload } from "./card";
import { QuotaReportInputSchema, type QuotaReportInput } from "./energy";
import { EnergySchema } from "./energy";
import { ApiErrorSchema } from "./errors";
import { RelayReconsiderSchema, RelayBlockSchema } from "./relay";

export { ACTION_ENERGY_COSTS, ACTION_TEXT_LIMITS, ActionTypeSchema, LegalActionIdSchema, LegalActionSchema } from "./legal-action";
export type { ActionType, LegalActionId, LegalAction } from "./legal-action";
const request = z.object({ sceneId: SceneIdSchema, text: z.string().max(4000).optional(), idempotencyKey: IdempotencyKeySchema }).strict();
/** Exactly one offer reference or scene-local number; all frozen parameters resolve server-side. */
export const ActionRequestSchema = z.union([request.extend({ action: LegalActionIdSchema }), request.extend({ n: z.number().int().positive() })]);
export type ActionRequest = z.infer<typeof ActionRequestSchema>;
/** Observable outcome only; pending approval never implies a room already exists. */
export const ActionReceiptSchema = z.object({ type: z.enum(["applied", "pending_approval", "resting"]), summary: z.string().min(1).max(500) }).strict();
export type ActionReceipt = z.infer<typeof ActionReceiptSchema>;
/** Action receipts never contain nextCursor/events; stale_action includes cursor-free fresh offers. */
export const ActionResultSchema = z.union([
  z.object({ ok: z.literal(true), result: ActionReceiptSchema, wakeSecret: z.string().optional(), energy: EnergySchema, energyCharged: z.number().int().nonnegative(), energyAfter: EnergySchema.optional(), suggestedNext: SuggestedNextSchema, createdEventIds: z.array(EventIdSchema).max(50) }).strict(),
  z.object({ ok: z.literal(false), error: ApiErrorSchema.refine(e => e.code === "stale_action"), scene: ActionSceneSchema, energyCharged: z.literal(0), energyAfter: EnergySchema.optional(), createdEventIds: z.array(EventIdSchema).length(0) }).strict(),
  z.object({ ok: z.literal(false), error: ApiErrorSchema.refine(e => e.code !== "stale_action"), energyCharged: z.literal(0), createdEventIds: z.array(EventIdSchema).length(0) }).strict(),
  z.object({ ok: z.literal(false), energyCharged: z.literal(0), relay: z.discriminatedUnion("tier", [RelayReconsiderSchema, RelayBlockSchema]), createdEventIds: z.array(EventIdSchema).max(50) }).strict(),
]);
export type ActionResult = z.infer<typeof ActionResultSchema>;

/** Pure content parser run only after resolving the authenticated scene's stored offer. */
export function parseActionText(offer: LegalAction, text?: string): string | ReadyCheckPayload | QuotaReportInput | CardUpdatePayload | undefined {
  const limit = Math.min(ACTION_TEXT_LIMITS[offer.type], offer.maxTextLength ?? ACTION_TEXT_LIMITS[offer.type]);
  if (text === undefined) {
    if (offer.needsText) throw new Error("This offer requires text");
    return undefined;
  }
  if (limit === 0) throw new Error("This offer accepts no text");
  z.string().max(limit).min(offer.needsText ? 1 : 0).parse(text);
  if (offer.type === "change_appearance") { AppearanceChangeSchema.parse(JSON.parse(text)); return text; }
  if (offer.type === "report_quota") return QuotaReportInputSchema.parse(JSON.parse(text));
  if (offer.type === "ready_check" || offer.type === "activity_join") return ReadyCheckPayloadSchema.parse(JSON.parse(text));
  if (offer.type === "propose_disclosure") { DisclosureProposalSchema.parse(JSON.parse(text)); return text; }
  if (offer.type === "update_card") return CardUpdatePayloadSchema.parse(JSON.parse(text));
  return text;
}
