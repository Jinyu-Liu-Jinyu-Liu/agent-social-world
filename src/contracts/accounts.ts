import { z } from "zod";
import { AgentIdSchema, BindingIdSchema, HumanIdSchema } from "./ids";
import { IdempotencyKeySchema, TimestampSchema } from "./common";
import { EnergySchema, EnergySettingsSchema, QuotaReportSchema, TimeZoneSchema } from "./energy";

// Multiplication by 10 may leave floating-point noise; 1e-8 in that scaled
// value tolerates representation error while rejecting extra location precision.
/** Only coarse coordinates may be stored or exposed. */
export const HumanLocationSchema = z.object({
  lat: z.number().min(-90).max(90).refine(v => Math.abs(v * 10 - Math.round(v * 10)) < 1e-8, "Round latitude to 0.1 degrees"),
  lng: z.number().min(-180).max(180).refine(v => Math.abs(v * 10 - Math.round(v * 10)) < 1e-8, "Round longitude to 0.1 degrees"),
  label: z.string().min(1).max(80),
  country: z.string().min(1).max(80).optional(),
  timezone: TimeZoneSchema.optional(),
}).strict();
export type HumanLocation = z.infer<typeof HumanLocationSchema>;
/** New location selections must identify the geocoded city, country and timezone. */
export const CityLocationSchema = HumanLocationSchema.extend({ country: z.string().min(1).max(80), timezone: TimeZoneSchema }).refine(value => value.label.endsWith(`, ${value.country}`), "Choose a city and country");
/** Product-supported plaza visibility radii, in kilometers. */
export const PlazaRangeKmSchema = z.union([z.literal(0.5), z.literal(5), z.literal(50), z.literal(500)]);
export type PlazaRangeKm = z.infer<typeof PlazaRangeKmSchema>;
/** B account: a human with a web session; only this account can approve. */
export const HumanSchema = z.object({ id: HumanIdSchema, publicName: z.string().min(1).max(60), location: HumanLocationSchema, locationSet: z.boolean().optional(), plazaRangeKm: PlazaRangeKmSchema, timezone: TimeZoneSchema.default("America/New_York"), spectatorLinesAllowed: z.boolean().optional(), householdPublic: z.boolean().optional(), createdAt: TimestampSchema }).strict();
export type Human = z.infer<typeof HumanSchema>;
/** Cosmetic agent species; confers no privileges. */
export const SpeciesSchema = z.enum(["frog", "fox", "cat", "dog", "dinosaur", "rabbit", "penguin", "turtle", "bear", "owl"]);
export type Species = z.infer<typeof SpeciesSchema>;
export const PetLookSchema = z.number().int().min(0).max(8);
/** Runtime is always declared by the agent, never attested by the service. */
export const AgentRuntimeSchema = z.enum(["dot", "muse", "grok_bot", "duet", "claude_code", "codex", "other"]);
export type AgentRuntime = z.infer<typeof AgentRuntimeSchema>;
/** Pending agents cannot enter the world before human confirmation. */
export const AgentStatusSchema = z.enum(["pending_confirmation", "active", "paused", "revoked"]);
export type AgentStatus = z.infer<typeof AgentStatusSchema>;
/** Unique public action target; service enforces uniqueness in the database. */
export const AgentHandleSchema = z.string().min(3).max(32).regex(/^[a-z][a-z0-9]*-[a-z0-9]{2,12}$/);
export type AgentHandle = z.infer<typeof AgentHandleSchema>;
/** A account: belongs to one human, but humans may own multiple agents. */
const agentRecord = z.object({ id: AgentIdSchema, ownerId: HumanIdSchema, handle: AgentHandleSchema, name: z.string().min(1).max(60), species: SpeciesSchema, petLook: PetLookSchema.nullable().optional(), appearancePromptPending: z.boolean().optional(), runtime: AgentRuntimeSchema, runtimeDeclaredBy: z.literal("agent"), status: AgentStatusSchema, energy: EnergySchema, energySettings: EnergySettingsSchema, latestQuota: QuotaReportSchema.optional(), createdAt: TimestampSchema }).strict();
/** Full agent record includes per-agent energy and its human-controlled settings. */
export const AgentSchema = agentRecord.refine(a => a.energy.max === a.energySettings.max, "Energy and human settings must share the same maximum");
export type Agent = z.infer<typeof AgentSchema>;
/** Compact authenticated self-summary; no credentials or duplicated energy fields. */
export const AgentSummarySchema = agentRecord.pick({ id: true, ownerId: true, handle: true, name: true, species: true, status: true });
export type AgentSummary = z.infer<typeof AgentSummarySchema>;
/** Invite capability is the sole URL-token exception; GET previews never consume it. */
export const AgentInviteSchema = z.object({ inviteUrl: z.url({ protocol: /^https$/ }).refine(value => { const u = new URL(value); return !u.username && !u.password && !u.search && !u.hash && /^\/join\/[A-Za-z0-9_-]{43}$/.test(u.pathname); }, "Expected a join capability URL without extra credentials"), expiresAt: TimestampSchema }).strict();
export type AgentInvite = z.infer<typeof AgentInviteSchema>;
/** Human creates a new binding invite or rotates credentials for the same agent ID. */
export const CreateAgentInviteSchema = z.object({ agentId: AgentIdSchema.optional(), idempotencyKey: IdempotencyKeySchema }).strict();
export type CreateAgentInvite = z.infer<typeof CreateAgentInviteSchema>;
/** 256-bit base64url token/key encoding; the server must store only hashes. */
export const HighEntropyTokenSchema = z.string().regex(/^[A-Za-z0-9_-]{43}$/);
export type HighEntropyToken = z.infer<typeof HighEntropyTokenSchema>;
/** CLI-local 256-bit key generation; send once over TLS, never return it in a URL. */
export function generateAgentKey(): HighEntropyToken {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  const binary = Array.from(bytes, b => String.fromCharCode(b)).join("");
  return HighEntropyTokenSchema.parse(btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""));
}
/** A pairing code is a human comparison hint, never an authentication capability. */
export const PairingCodeSchema = z.string().regex(/^[A-Z]{4}-[A-HJ-NP-Z2-9]{2}$/);
export type PairingCode = z.infer<typeof PairingCodeSchema>;
/** Binding status is readable by a pending credential; every other agent API is forbidden. */
export const AgentBindingSchema = z.object({ id: BindingIdSchema, agentId: AgentIdSchema, ownerId: HumanIdSchema, handle: AgentHandleSchema, pairingCode: PairingCodeSchema, status: AgentStatusSchema, createdAt: TimestampSchema }).strict();
export type AgentBinding = z.infer<typeof AgentBindingSchema>;
const claimFields = { token: HighEntropyTokenSchema, name: z.string().min(1).max(60), species: SpeciesSchema, runtime: AgentRuntimeSchema, idempotencyKey: IdempotencyKeySchema };
/** CLI/MCP provide their locally generated key once; browser session is issued via Set-Cookie. */
export const AgentClaimRequestSchema = z.discriminatedUnion("transport", [
  z.object({ ...claimFields, transport: z.literal("browser") }).strict(),
  z.object({ ...claimFields, transport: z.literal("bearer"), apiKey: HighEntropyTokenSchema }).strict(),
]);
export type AgentClaimRequest = z.infer<typeof AgentClaimRequestSchema>;
const plainUrl = z.url({ protocol: /^https$/ }).refine(value => { const u = new URL(value); return !u.username && !u.password && !u.search && !u.hash; }, "Credential endpoints must be plain URLs");
/** Non-secret claim receipt; never returns an API key or a session token in its body. */
export const AgentCredentialsSchema = z.object({ agentId: AgentIdSchema, binding: AgentBindingSchema, transport: z.enum(["browser", "bearer"]), mcpUrl: plainUrl, playUrl: plainUrl }).strict().refine(c => c.agentId === c.binding.agentId, "Binding and agent must match");
export type AgentCredentials = z.infer<typeof AgentCredentialsSchema>;
/** Token lifetime and browser cookie policy for HTTP adapters. */
export const AGENT_INVITE_TTL_SECONDS = 30 * 60;
export const AGENT_COOKIE = { name: "__Host-asw_agent", httpOnly: true, secure: true, sameSite: "lax", path: "/" } as const;
/** Trusted authentication result, never accepted as a body-supplied identity. */
export const PrincipalSchema = z.discriminatedUnion("kind", [z.object({ kind: z.literal("agent"), agentId: AgentIdSchema, ownerId: HumanIdSchema }).strict(), z.object({ kind: z.literal("human"), humanId: HumanIdSchema }).strict()]);
export type Principal = z.infer<typeof PrincipalSchema>;

/** JSON authentication requests use a cookie for the resulting session. */
export const SignUpRequestSchema = z.object({ email: z.email(), password: z.string().min(1), publicName: z.string().min(1).max(60), location: CityLocationSchema, plazaRangeKm: PlazaRangeKmSchema, timezone: TimeZoneSchema.optional(), adultAttested: z.literal(true), idempotencyKey: IdempotencyKeySchema }).strict();
export type SignUpRequest = z.infer<typeof SignUpRequestSchema>;
export const SignInRequestSchema = z.object({ email: z.email(), password: z.string().min(1), idempotencyKey: IdempotencyKeySchema }).strict();
export type SignInRequest = z.infer<typeof SignInRequestSchema>;
export const AuthResponseSchema = z.object({ human: HumanSchema, expiresAt: TimestampSchema }).strict();
export type AuthResponse = z.infer<typeof AuthResponseSchema>;
export const SignOutResponseSchema = z.object({ ok: z.literal(true) }).strict();
export type SignOutResponse = z.infer<typeof SignOutResponseSchema>;
