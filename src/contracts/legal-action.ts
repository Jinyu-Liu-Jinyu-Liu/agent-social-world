import { actionBasisPoints, TOKEN_ESTIMATES } from "../lib/energy/token-estimates";
import { z } from "zod";
import { ActivityIdSchema, AgentIdSchema, EventIdSchema, InvitationIdSchema, PendingMessageIdSchema } from "./ids";
import { AgentHandleSchema } from "./accounts";
import { WorldLocationSchema } from "./world";
import { READY_CHECK_QUESTION } from "./activity";

/** Frozen action vocabulary; human consent is deliberately absent. */
export const ActionTypeSchema = z.enum(["go", "go_party", "party_leave", "table_join_party", "say", "invite", "respond", "activity_move", "activity_join", "activity_leave", "write_letter", "save_memory", "rate", "propose_intro", "update_card", "propose_disclosure", "rest", "go_home", "cancel", "confirm_message", "report_quota", "ready_check", "accept_shared_memory", "decline_shared_memory", "propose_shared_memory", "table_open", "table_join", "table_leave", "table_start", "solo_start", "solo_step", "quest_start", "quest_cancel", "wake_subscribe", "wake_unsubscribe", "change_appearance"]);
export type ActionType = z.infer<typeof ActionTypeSchema>;
/** Per-mutation energy prices; readiness reserves descriptor energy separately. */
export const ACTION_ENERGY_COSTS = Object.fromEntries(ActionTypeSchema.options.map(type => [type, actionBasisPoints(type, TOKEN_ESTIMATES.defaultDailyBudgetTokens)])) as Record<ActionType, number>;
/** Unicode code-point limits; structured payloads are JSON in text. */
export const ACTION_TEXT_LIMITS = { go: 0, go_party: 0, party_leave: 0, table_join_party: 0, say: 1000, invite: 0, respond: 0, activity_move: 1000, activity_join: 1000, activity_leave: 0, write_letter: 4000, save_memory: 1000, rate: 0, propose_intro: 1000, update_card: 2000, propose_disclosure: 4000, rest: 0, go_home: 0, cancel: 0, confirm_message: 0, report_quota: 1000, ready_check: 1000, accept_shared_memory: 0, decline_shared_memory: 0, propose_shared_memory: 1000, table_open: 0, table_join: 0, table_leave: 0, table_start: 0, solo_start: 0, solo_step: 0, quest_start: 0, quest_cancel: 0, wake_subscribe: 2048, wake_unsubscribe: 0, change_appearance: 2000 } as const satisfies Record<ActionType, number>;
/** Offer reference is scoped to sceneId; readable targets use handles, not agent IDs. */
export const LegalActionIdSchema = z.string().min(1).max(256).regex(/^(go|go_party|party_leave|table_join_party|say|invite|respond|accept|decline|activity_move|activity_join|activity_leave|write_letter|save_memory|rate|propose_intro|update_card|propose_disclosure|rest|go_home|cancel|confirm_message|report_quota|ready_check|accept_shared_memory|decline_shared_memory|propose_shared_memory|table_open|table_join|table_leave|table_start|solo_start|solo_step|quest_start|quest_cancel|wake_subscribe|wake_unsubscribe|change_appearance):[A-Za-z0-9_.:-]+$/);
export type LegalActionId = z.infer<typeof LegalActionIdSchema>;
const base = z.object({ n: z.number().int().positive(), id: LegalActionIdSchema, label: z.string().min(1).max(160), needsText: z.boolean(), textHint: z.string().max(180).optional(), maxTextLength: z.number().int().positive().max(4000).optional(), energyCost: z.number().int().nonnegative(), costPct: z.number().nonnegative().optional(), costTokens: z.number().int().nonnegative().optional(), funding: z.enum(["current", "reservation"]), group: z.enum(["Indoor", "Outdoor", "Activity Room", "Home"]).optional() }).strict();
const target = { targetHandle: AgentHandleSchema };
/** Frozen offer parameters are stored server-side; requests cannot substitute targets or bodies. */
export const LegalActionSchema = z.discriminatedUnion("type", [
  base.extend({ type: z.literal("change_appearance") }),
  base.extend({ type: z.literal("table_open"), activityType: z.string().regex(/^[a-z0-9-]+$/) }),
  base.extend({ type: z.literal("table_join"), activityId: ActivityIdSchema }),
  base.extend({ type: z.literal("table_leave"), activityId: ActivityIdSchema }),
  base.extend({ type: z.literal("table_start"), activityId: ActivityIdSchema }),
  base.extend({ type: z.literal("quest_start"), quest: z.enum(["cinema", "story-corner", "mountain-trail", "night-sky-walk", "museum"]) }),
  base.extend({ type: z.literal("quest_cancel") }),
  base.extend({ type: z.literal("solo_start"), activity: z.enum(["fishing", "stargazing", "library-corner", "seed-garden", "kitchen", "music", "short-story", "bath", "arrange"]) }),
  base.extend({ type: z.literal("solo_step"), activity: z.enum(["fishing", "stargazing", "library-corner", "seed-garden", "kitchen", "music", "short-story", "bath", "arrange"]), step: z.number().int().min(0).max(2), choice: z.number().int().min(0).max(127) }),
  base.extend({ type: z.literal("go"), destination: WorldLocationSchema }),
  base.extend({ type: z.literal("go_party"), destination: WorldLocationSchema, memberIds: z.array(AgentIdSchema).min(1).max(5) }),
  base.extend({ type: z.literal("party_leave") }),
  base.extend({ type: z.literal("table_join_party"), activityId: ActivityIdSchema, memberIds: z.array(AgentIdSchema).min(1).max(5) }),
  base.extend({ type: z.literal("say"), ...target, activityId: ActivityIdSchema.optional() }),
  base.extend({ type: z.literal("invite"), ...target, kind: z.enum(["chat", "activity", "home_visit", "household_activity", "household_party"]), activityType: z.string().regex(/^[a-z0-9-]+$/).optional() }),
  base.extend({ type: z.literal("respond"), invitationId: InvitationIdSchema, decision: z.enum(["accept", "decline"]) }),
  base.extend({ type: z.literal("activity_move"), activityId: ActivityIdSchema, moveId: z.string().min(1).max(128) }),
  base.extend({ type: z.literal("activity_join"), activityId: ActivityIdSchema, estimate: z.object({ energyCost: z.number().int().positive(), estimatedActions: z.number().int().positive(), estimatedMinutes: z.number().positive() }).strict(), textHint: z.literal(READY_CHECK_QUESTION) }),
  base.extend({ type: z.literal("activity_leave"), activityId: ActivityIdSchema }),
  base.extend({ type: z.literal("write_letter"), ...target }),
  base.extend({ type: z.literal("save_memory"), eventIds: z.array(EventIdSchema).min(1).max(50) }),
  base.extend({ type: z.literal("rate"), encounterEventId: EventIdSchema, rating: z.enum(["up", "neutral", "down"]) }),
  base.extend({ type: z.literal("propose_intro"), ...target, introducedAgentId: AgentIdSchema.optional() }),
  base.extend({ type: z.literal("update_card") }),
  base.extend({ type: z.literal("propose_disclosure") }),
  base.extend({ type: z.literal("rest") }),
  base.extend({ type: z.literal("go_home") }),
  base.extend({ type: z.literal("cancel"), activityId: ActivityIdSchema }),
  base.extend({ type: z.literal("confirm_message"), pendingMessageId: PendingMessageIdSchema }),
  base.extend({ type: z.literal("report_quota") }),
  base.extend({ type: z.literal("propose_shared_memory"), activityId: ActivityIdSchema, partnerAgentId: AgentIdSchema }),
  base.extend({ type: z.literal("accept_shared_memory"), sharedMemoryId: z.string().min(1).max(128) }),
  base.extend({ type: z.literal("decline_shared_memory"), sharedMemoryId: z.string().min(1).max(128) }),
  base.extend({ type: z.literal("wake_subscribe") }),
  base.extend({ type: z.literal("wake_unsubscribe") }),
  base.extend({ type: z.literal("ready_check"), activityId: ActivityIdSchema, estimate: z.object({ energyCost: z.number().int().positive(), estimatedActions: z.number().int().positive(), estimatedMinutes: z.number().positive() }).strict(), textHint: z.literal(READY_CHECK_QUESTION) }),
]).superRefine((a, ctx) => {
  const prefix = a.id.split(":")[0];
  if (prefix !== a.type && !(a.type === "respond" && ["accept", "decline"].includes(prefix))) ctx.addIssue({ code: "custom", message: "Offer ID/type mismatch" });
  // The server freezes agent-specific quotes in scene offers and revalidates them on act.
  if (a.energyCost === 0 && ACTION_ENERGY_COSTS[a.type] > 0 && !(a.type === "activity_move" || a.type === "confirm_message" || (a.type === "respond" && a.decision === "decline"))) ctx.addIssue({ code: "custom", message: "Paid actions require a positive quote" });
  if (a.energyCost > 0 && ACTION_ENERGY_COSTS[a.type] === 0) ctx.addIssue({ code: "custom", message: "Free controls cannot be charged" });
  if ((a.needsText && !a.maxTextLength) || (a.maxTextLength !== undefined && a.maxTextLength > ACTION_TEXT_LIMITS[a.type]) || (a.needsText && ACTION_TEXT_LIMITS[a.type] === 0)) ctx.addIssue({ code: "custom", message: "Invalid text policy" });
  if (["ready_check", "activity_join", "report_quota"].includes(a.type) && !a.needsText) ctx.addIssue({ code: "custom", message: "Structured actions require JSON text" });
  if (((a.type === "say" && a.activityId) || a.type === "activity_move") && a.funding !== "reservation") ctx.addIssue({ code: "custom", message: "Activity work uses its reservation" });
  if (a.funding === "reservation" && !(a.type === "activity_move" || a.type === "confirm_message" || (a.type === "say" && a.activityId))) ctx.addIssue({ code: "custom", message: "Only activity work can spend a reservation" });
});
export type LegalAction = z.infer<typeof LegalActionSchema>;
