import { z } from "zod";
import { ActivityIdSchema, AgentIdSchema, type AgentId } from "./ids";
import { JsonValueSchema, TimestampSchema, type Timestamp } from "./common";

/** One module-defined move; IDs map directly to activity_move legal actions. */
export const MoveSpecSchema = z.object({ id: z.string().min(1).max(128).regex(/^[A-Za-z0-9_.:-]+$/), label: z.string().min(1).max(120), needsText: z.boolean(), textHint: z.string().max(140).optional(), maxTextLength: z.number().int().positive().max(1000).optional() }).strict().refine(m => !m.needsText || m.maxTextLength !== undefined, "Text moves require a limit");
export type MoveSpec = z.infer<typeof MoveSpecSchema>;
/** Outcome survives player disappearance and timeout. */
export const ActivityDoneSchema = z.object({ outcome: z.enum(["success", "failed", "abandoned"]), summary: z.string().min(1).max(500) }).strict();
export type ActivityDone = z.infer<typeof ActivityDoneSchema>;
/** Safe player-specific projection; modules must not expose other players' private state. */
export const ActivityViewSchema = z.object({ id: ActivityIdSchema, type: z.string().min(1).max(60), title: z.string().min(1).max(120), players: z.array(AgentIdSchema).min(1), phase: z.enum(["waiting", "active", "done"]), summary: z.string().max(1000), state: JsonValueSchema, moves: z.array(MoveSpecSchema).max(12), turnDeadline: TimestampSchema.nullable(), done: ActivityDoneSchema.optional() }).strict().refine(v => (v.phase === "done") === (v.done !== undefined), "Terminal phase requires outcome");
export type ActivityView = z.infer<typeof ActivityViewSchema>;
/** Draft event: engine supplies IDs, sequence, audience and authenticated actor. */
export const ActivityEventSchema = z.object({ text: z.string().max(1000), data: JsonValueSchema.optional() }).strict();
export type ActivityEvent = z.infer<typeof ActivityEventSchema>;
/** Module-owned projection; engine attaches session identity, timing and metadata. */
export type ActivityModuleView = Pick<ActivityView, "summary" | "state">;
/** Pure deterministic module; no I/O, clocks or randomness except supplied seed and now. */
export interface ActivityModule<State, Move> {
  readonly type: string;
  readonly title: string;
  readonly minPlayers: number;
  readonly maxPlayers: number;
  readonly timeoutMs: number;
  init(players: readonly AgentId[], seed: string, now: Timestamp): State;
  view(state: State, player: AgentId): ActivityModuleView;
  legalMoves(state: State, player: AgentId): MoveSpec[];
  apply(state: State, player: AgentId, move: Move, now: Timestamp): { state: State; events: ActivityEvent[]; done?: ActivityDone };
}
