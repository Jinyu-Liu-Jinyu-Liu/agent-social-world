import { ActivityEventSchema, JsonValueSchema, MoveSpecSchema, type ActivityDone, type ActivityEvent, type ActivityModule, type ActivityModuleView, type AgentId, type MoveSpec, type Timestamp } from "../../contracts";

/** Module state remains server-private; only the player's explicit view may leave the engine. */
export function playerView<S, M>(module: ActivityModule<S, M>, state: S, players: readonly AgentId[], player: AgentId): { view: ActivityModuleView; moves: MoveSpec[] } {
  if (!players.includes(player)) throw new Error("Player is not a participant");
  const view = module.view(state, player);
  if (typeof view.summary !== "string" || view.summary.length > 1000) throw new Error("Invalid module summary");
  JsonValueSchema.parse(view.state);
  const moves = module.legalMoves(state, player).map(move => MoveSpecSchema.parse(move));
  if (moves.length > 12 || new Set(moves.map(move => move.id)).size !== moves.length) throw new Error("Invalid module moves");
  return { view, moves };
}
/** Caller performs authorization, relay, energy and transaction work around this pure step. */
export function applyMove<S, M>(module: ActivityModule<S, M>, state: S, players: readonly AgentId[], player: AgentId, moveId: string, move: M, now: Timestamp): { state: S; events: ActivityEvent[]; done?: ActivityDone } {
  if (!playerView(module, state, players, player).moves.some(candidate => candidate.id === moveId)) throw new Error("Move is not legal for this player");
  const result = module.apply(state, player, move, now);
  JsonValueSchema.parse(result.state);
  return { ...result, events: result.events.map(event => ActivityEventSchema.parse(event)) };
}
