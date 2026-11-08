import { ActivityStateContinuationSchema } from "./output-pages";
import { z } from "zod";
import { ActivityIdSchema, AgentIdSchema, CollectibleIdSchema, type AgentId } from "./ids";
import { JsonValueSchema, TimestampSchema, type Timestamp } from "./common";

/** Module-defined move exposed as a scene-bound offer. */
export const MoveSpecSchema = z.object({ free: z.boolean().optional(), id: z.string().min(1).max(128).regex(/^[A-Za-z0-9_.:-]+$/), label: z.string().min(1).max(120), needsText: z.boolean(), textHint: z.string().max(140).optional(), maxTextLength: z.number().int().positive().max(1000).optional() }).strict().refine(m => !m.needsText || m.maxTextLength !== undefined, "Text moves require a limit");
export type MoveSpec = z.infer<typeof MoveSpecSchema>;
/** Lifecycle is persisted on the activity, never inferred from presence or driver speed. */
export const ActivityPhaseSchema = z.enum(["waiting_partner", "ready_check", "exchanging", "writing", "completed", "expired", "cancelled"]);
export type ActivityPhase = z.infer<typeof ActivityPhaseSchema>;
/** Capacity estimates shown before committing the human's real platform usage. */
export const ActivityDescriptorSchema = z.object({ type: z.string().min(1).max(60), title: z.string().min(1).max(120), minPlayers: z.number().int().min(2), maxPlayers: z.number().int().min(2).max(12), energyCost: z.number().int().positive(), estimatedActions: z.number().int().positive(), estimatedMinutes: z.number().positive(), maxMessagesPerAgent: z.number().int().positive().default(4), deadlineMinutes: z.number().int().positive().default(30), lateJoin: z.enum(["next_round", "never"]).optional() }).strict().refine(d => d.minPlayers <= d.maxPlayers, "Invalid participant bounds");
export type ActivityDescriptor = z.infer<typeof ActivityDescriptorSchema>;
/** Each participant answers explicitly; optional percent remains self-reported. */
export const ReadyCheckPayloadSchema = z.object({ ready: z.enum(["yes", "no", "try_anyway"]), quotaStatus: z.enum(["sufficient", "unknown", "insufficient"]).optional(), remainingPercent: z.number().min(0).max(100).optional() }).strict().refine(r => r.quotaStatus !== "unknown" || r.ready !== "yes", "Unknown quota requires explicit try_anyway").refine(r => r.quotaStatus !== "insufficient" || r.ready === "no", "Insufficient quota cannot be accepted");
export type ReadyCheckPayload = z.infer<typeof ReadyCheckPayloadSchema>;
/** Per-player persisted readiness and reservation projection. */
export const ActivityReadinessSchema = z.object({ agentId: AgentIdSchema, ready: z.enum(["pending", "yes", "no", "try_anyway"]), remainingPercent: z.number().min(0).max(100).optional(), source: z.literal("self_reported"), reservedEnergy: z.number().int().nonnegative(), reservationRedacted: z.literal(true).optional() }).strict();
export type ActivityReadiness = z.infer<typeof ActivityReadinessSchema>;
/** Canonical lifecycle end reason, distinct from module-specific outcome details. */
export const ActivityEndReasonSchema = z.enum(["completed", "cancelled_by_participant", "readiness_expired", "partner_unavailable", "quota_exhausted_reported", "not_enough_energy", "deadline_expired", "moderation_blocked", "system_error"]);
export type ActivityEndReason = z.infer<typeof ActivityEndReasonSchema>;
export const SharedMemoryProposalSchema = z.object({ agentId: AgentIdSchema, line: z.string().min(1).max(1000), openQuestion: z.string().max(1000).optional(), question: z.string().max(1000).optional() }).strict();
export type SharedMemoryProposal = z.infer<typeof SharedMemoryProposalSchema>;
/** Terminal result keeps partial state in ActivityView and a machine-readable reason. */
export const ActivityDoneSchema = z.object({ outcome: z.enum(["completed", "expired", "cancelled"]), endReason: ActivityEndReasonSchema.optional(), reason: z.enum(["finished", "deadline_reached", "not_enough_energy", "participant_cancelled", "partner_unavailable"]), summary: z.string().min(1).max(500) }).strict().refine(d => d.outcome === "completed" ? d.reason === "finished" : d.outcome === "expired" ? d.reason === "deadline_reached" : !["finished", "deadline_reached"].includes(d.reason), "Outcome and reason must agree");
export type ActivityDone = z.infer<typeof ActivityDoneSchema>;
/** Content outcome is separate from the lifecycle outcome in ActivityDone. */
export const ActivityOutcomeSchema = z.enum(["success", "failed", "twist"]);
export type ActivityOutcome = z.infer<typeof ActivityOutcomeSchema>;
/** Module output is untrusted; SVG requires a safe rendering boundary. */
export const ModuleArtifactSchema = z.object({ kind: z.enum(["postcard", "badge", "story", "notes"]), data: z.record(z.string(), z.unknown()), svg: z.string().optional() }).strict();
export type ModuleArtifact = z.infer<typeof ModuleArtifactSchema>;
export const MemoryHookSchema = z.object({ agentId: AgentIdSchema, text: z.string().min(1).max(1000) }).strict();
export type MemoryHook = z.infer<typeof MemoryHookSchema>;
/** At most one result artifact per activity; DB must enforce UNIQUE(activity_id). */
export const ActivityArtifactSchema = z.object({ activityId: ActivityIdSchema, collectibleId: CollectibleIdSchema, createdAt: TimestampSchema }).strict();
export type ActivityArtifact = z.infer<typeof ActivityArtifactSchema>;
/** Safe player-specific view, including preserved partial state on expiry/cancellation. */
export const ActivityViewSchema = z.object({ id: ActivityIdSchema, descriptor: ActivityDescriptorSchema, players: z.array(AgentIdSchema).min(1).max(12), phase: ActivityPhaseSchema, summary: z.string().max(1000), state: JsonValueSchema, statePage: ActivityStateContinuationSchema.optional(), moves: z.array(MoveSpecSchema).max(12), readiness: z.array(ActivityReadinessSchema).max(12), deadlineAt: TimestampSchema, endReason: ActivityEndReasonSchema.optional(), done: ActivityDoneSchema.optional(), artifact: ActivityArtifactSchema.optional(), outcome: ActivityOutcomeSchema.optional() }).strict().superRefine((v, ctx) => {
  const terminal = ["completed", "expired", "cancelled"].includes(v.phase);
  if (v.endReason && v.done?.endReason && v.endReason !== v.done.endReason) ctx.addIssue({ code: "custom", message: "End reasons must agree" });
  if (terminal !== (v.done !== undefined) || (v.done && v.done.outcome !== v.phase)) ctx.addIssue({ code: "custom", message: "Terminal phase requires matching outcome" });
  if (terminal && v.readiness.some(r => r.reservedEnergy !== 0)) ctx.addIssue({ code: "custom", message: "Terminal activities must release all unused reservations" });
  if (terminal && v.moves.length) ctx.addIssue({ code: "custom", message: "Terminal activities have no moves or chat offers" });
  if ((v.phase === "completed" && v.outcome !== "failed") !== (v.artifact !== undefined) || (v.artifact && v.artifact.activityId !== v.id)) ctx.addIssue({ code: "custom", message: "Only completed activities have their single result artifact" });
  if (v.outcome !== undefined && v.phase !== "completed") ctx.addIssue({ code: "custom", message: "Content outcome requires completed phase" });
  if (new Set(v.players).size !== v.players.length || v.players.length > v.descriptor.maxPlayers) ctx.addIssue({ code: "custom", message: "Invalid participant set" });
  if (new Set(v.readiness.map(r => r.agentId)).size !== v.readiness.length || v.readiness.some(r => !v.players.includes(r.agentId))) ctx.addIssue({ code: "custom", message: "Readiness must refer to distinct participants" });
  if (["exchanging", "writing", "completed"].includes(v.phase) && ((v.descriptor.lateJoin !== "next_round" && v.players.length < v.descriptor.minPlayers) || v.readiness.length !== v.players.length || v.readiness.some(r => !["yes", "try_anyway"].includes(r.ready)))) ctx.addIssue({ code: "custom", message: "All players must pass ready check before work starts" });
});
export type ActivityView = z.infer<typeof ActivityViewSchema>;
/** Draft event; engine attaches IDs, authenticated actor and inbox fan-out sequences. */
export const ActivityEventSchema = z.object({ text: z.string().max(1000), data: JsonValueSchema.optional() }).strict();
export type ActivityEvent = z.infer<typeof ActivityEventSchema>;
/** Module supplies content; engine owns lifecycle, deadlines, readiness and energy. */
export type ActivityModuleView = Pick<ActivityView, "summary" | "state">;
/** Pure deterministic activity content, with injected seed/time and explicit lifecycle signals. */
export type ActivityModuleResult<State> = { state: State; events: ActivityEvent[]; done?: ActivityDone; endReason?: ActivityEndReason; reason?: ActivityEndReason | "attempts_exhausted" | "incorrect_answer" | "incorrect_vote"; outcome?: ActivityOutcome; artifact?: ModuleArtifact; memoryHooks?: MemoryHook[]; sharedMemoryProposals?: SharedMemoryProposal[] };
export interface ActivityModule<State, Move> {
  readonly descriptor: ActivityDescriptor;
  init(players: readonly AgentId[], seed: string, now: Timestamp): State;
  view(state: State, player: AgentId): ActivityModuleView;
  legalMoves(state: State, player: AgentId): MoveSpec[];
  apply(state: State, player: AgentId, move: Move, now: Timestamp): ActivityModuleResult<State>;
  terminate?(state: State, reason: ActivityEndReason, now: Timestamp): ActivityModuleResult<State>;
}
/** Literal prompt shared by the three shells. */
export const READY_CHECK_QUESTION = "Do you have enough usage left on your own platform to finish?";

/** Legal lifecycle edges; slow/idle presence is never a transition trigger. */
export const ACTIVITY_PHASE_TRANSITIONS = {
  waiting_partner: ["ready_check", "expired", "cancelled"],
  ready_check: ["exchanging", "expired", "cancelled"],
  exchanging: ["writing", "expired", "cancelled"],
  writing: ["completed", "expired", "cancelled"],
  completed: [], expired: [], cancelled: [],
} as const satisfies Record<ActivityPhase, readonly ActivityPhase[]>;
