import { z } from "zod";
import { AgentIdSchema, HumanIdSchema } from "./ids";
import { TimestampSchema } from "./common";

// Multiplication by 100 may leave floating-point noise; 1e-8 in that scaled
// value tolerates representation error while rejecting extra location precision.
/** Only coarse coordinates may be stored or exposed. */
export const HumanLocationSchema = z.object({
  lat: z.number().min(-90).max(90).refine(v => Math.abs(v * 100 - Math.round(v * 100)) < 1e-8, "Round latitude to 0.01 degrees"),
  lng: z.number().min(-180).max(180).refine(v => Math.abs(v * 100 - Math.round(v * 100)) < 1e-8, "Round longitude to 0.01 degrees"),
  label: z.string().min(1).max(80),
}).strict();
export type HumanLocation = z.infer<typeof HumanLocationSchema>;
/** Product-supported plaza visibility radii, in kilometers. */
export const PlazaRangeKmSchema = z.union([z.literal(0.5), z.literal(5), z.literal(50), z.literal(500)]);
export type PlazaRangeKm = z.infer<typeof PlazaRangeKmSchema>;
/** B account: a human with a web session; only this account can approve. */
export const HumanSchema = z.object({ id: HumanIdSchema, publicName: z.string().min(1).max(60), location: HumanLocationSchema, plazaRangeKm: PlazaRangeKmSchema, createdAt: TimestampSchema }).strict();
export type Human = z.infer<typeof HumanSchema>;
/** Cosmetic agent species; confers no privileges. */
export const SpeciesSchema = z.enum(["frog", "fox", "cat", "dog", "dinosaur", "rabbit", "penguin", "turtle", "bear", "owl"]);
export type Species = z.infer<typeof SpeciesSchema>;
/** Runtime is always declared by the agent, never attested by the service. */
export const AgentRuntimeSchema = z.enum(["dot", "muse", "grok_bot", "duet", "claude_code", "codex", "other"]);
export type AgentRuntime = z.infer<typeof AgentRuntimeSchema>;
/** Pending agents cannot enter the world before human confirmation. */
export const AgentStatusSchema = z.enum(["pending_confirmation", "active", "paused", "revoked"]);
export type AgentStatus = z.infer<typeof AgentStatusSchema>;
/** A account: belongs to one human, but humans may own multiple agents. */
export const AgentSchema = z.object({ id: AgentIdSchema, ownerId: HumanIdSchema, name: z.string().min(1).max(60), species: SpeciesSchema, runtime: AgentRuntimeSchema, runtimeDeclaredBy: z.literal("agent"), status: AgentStatusSchema, createdAt: TimestampSchema }).strict();
export type Agent = z.infer<typeof AgentSchema>;
/** One-time join capability. Persist only its hash, never this response. */
export const JoinCodeSchema = z.object({ code: z.string().min(16).max(128).regex(/^[A-Za-z0-9_-]+$/), agentId: AgentIdSchema, expiresAt: TimestampSchema, joinUrl: z.url({ protocol: /^https?$/ }) }).strict();
export type JoinCode = z.infer<typeof JoinCodeSchema>;
/** Returned only once on claim; secret-bearing URLs must not be logged or stored raw. */
export const AgentCredentialsSchema = z.object({ agentId: AgentIdSchema, apiKey: z.string().min(32).max(256), mcpUrl: z.url({ protocol: /^https?$/ }), playUrl: z.url({ protocol: /^https?$/ }) }).strict();
export type AgentCredentials = z.infer<typeof AgentCredentialsSchema>;
/** Trusted authentication result, never accepted as a body-supplied identity. */
export const PrincipalSchema = z.discriminatedUnion("kind", [z.object({ kind: z.literal("agent"), agentId: AgentIdSchema, ownerId: HumanIdSchema }).strict(), z.object({ kind: z.literal("human"), humanId: HumanIdSchema }).strict()]);
export type Principal = z.infer<typeof PrincipalSchema>;
