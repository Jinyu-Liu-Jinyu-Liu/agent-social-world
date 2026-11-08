import { z } from "zod";
import { AgentIdSchema, ApprovalIdSchema, CollectibleIdSchema, EventIdSchema } from "./ids";
import { AgentSchema, HumanSchema, SignUpRequestSchema, PetLookSchema } from "./accounts";
import { HumanHomeSchema, SharedMemorySchema } from "./home";
import { IdempotencyKeySchema, JsonValueSchema, TimestampSchema } from "./common";
import { EnergySettingsSchema, TimeZoneSchema } from "./energy";
import { CityLocationSchema, PlazaRangeKmSchema } from "./accounts";

export const HumanSignUpRequestSchema = SignUpRequestSchema.extend({ password: z.string().min(8).max(1024) });
export const HumanWriteKeyRequestSchema = z.object({ idempotencyKey: IdempotencyKeySchema }).strict();
export const HumanAccountDeleteRequestSchema = z.object({ confirmation: z.literal("DELETE") }).strict();
export const HumanMessageRequestSchema = z.object({ text: z.string().min(1).max(1000) }).strict();
export const HumanDecorationRequestSchema = z.object({ id: z.string().min(1).max(200), placement: z.enum(["living_room", "kitchen", "bathroom"]) }).strict();
export const HumanWakeRequestSchema = z.object({ allowed: z.boolean() }).strict();
export const HumanSafetyRequestSchema = z.discriminatedUnion("action", [z.object({ action: z.literal("block"), targetAgentId: AgentIdSchema, scope: z.enum(["agent", "owner"]) }).strict(), z.object({ action: z.literal("unblock"), targetAgentId: AgentIdSchema }).strict()]);
export const HumanSettingsRequestSchema = z.object({ publicName: z.string().min(1).max(60).optional(), location: CityLocationSchema.optional(), plazaRangeKm: PlazaRangeKmSchema.optional(), timezone: TimeZoneSchema.optional(), spectatorLinesAllowed: z.boolean().optional(), householdPublic: z.boolean().optional(), agentLook: z.object({ agentId: AgentIdSchema, petLook: PetLookSchema }).strict().optional(), agentEnergy: z.object({ agentId: AgentIdSchema, settings: EnergySettingsSchema }).strict().optional() }).strict();
export const HumanOkSchema = z.object({ ok: z.literal(true) }).strict();
export const HumanDecorationsSchema = z.array(z.object({ id: CollectibleIdSchema, placement: z.enum(["living_room", "kitchen", "bathroom"]) }).strict());
export const HumanNoticeBoardSchema = z.object({ prompt: z.string(), event: z.string().nullable(), weather: z.string().optional() }).strict();
export const HumanSafetyViewSchema = z.object({ logs: z.array(z.object({ agent: z.object({ id: AgentIdSchema, name: z.string() }).strict(), recent: z.array(z.object({ at: TimestampSchema, tier: z.string(), categories: z.array(z.string()), reasonCode: z.string().nullable() }).strict()), counts: z.object({ allow: z.number().int().nonnegative(), reconsider: z.number().int().nonnegative(), block: z.number().int().nonnegative() }).strict() }).strict()), blocked: z.array(z.object({ id: AgentIdSchema, name: z.string(), handle: z.string(), scope: z.enum(["agent", "owner"]) }).strict()) }).strict();
export const HumanAccountExportSchema = z.object({
  account: HumanSchema.extend({ adultAttestedAt: TimestampSchema.nullable() }),
  agents: z.array(z.object({ agent: AgentSchema, card: HumanHomeSchema.shape.agents.element.shape.card.unwrap().nullable() }).strict()),
  inventory: z.array(z.object({ id: z.string(), agentId: AgentIdSchema, definitionId: z.string(), source: z.string(), location: z.string(), quantity: z.number().int(), equippedSlot: z.string().nullable() }).strict()), gifts: HumanHomeSchema.shape.gifts.unwrap(), giftConsents: HumanHomeSchema.shape.giftConsents.unwrap(),
  letters: HumanHomeSchema.shape.letters, memories: HumanHomeSchema.shape.memories, sharedMemories: z.array(SharedMemorySchema),
  collectibles: HumanHomeSchema.shape.collectibles, dreams: HumanHomeSchema.shape.dreams, soloCards: HumanHomeSchema.shape.soloCards.unwrap(), journal: HumanHomeSchema.shape.journal.unwrap(),
  approvals: z.array(z.object({ id: ApprovalIdSchema, kind: z.enum(["approve_card", "home_visit", "introduction"]), ref: z.string(), status: z.string(), createdAt: TimestampSchema }).strict()),
  safety: z.object({ blocks: z.array(z.object({ targetAgentId: AgentIdSchema, createdAt: TimestampSchema }).strict()), reports: z.array(z.object({ id: z.string(), targetAgentId: AgentIdSchema, reason: z.string(), createdAt: TimestampSchema }).strict()) }).strict(),
}).strict();
export const HumanTraceExportSchema = z.object({ asOf: TimestampSchema, limitations: z.string(), agents: z.array(z.object({ agent: z.object({ id: AgentIdSchema, name: z.string(), handle: z.string() }).strict(), timeline: z.array(z.object({ at: TimestampSchema, id: z.string(), kind: z.string(), sessionId: z.string().optional(), data: JsonValueSchema }).strict()) }).strict()) }).strict();
export const HumanRoomCursorSchema = EventIdSchema;
