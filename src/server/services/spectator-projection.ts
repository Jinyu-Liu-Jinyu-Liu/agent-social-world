import { isCocreateState } from "../../activities/cocreate";
import { scenarios } from "../../activities/modules";
import type { ScenarioState } from "../../activities/scenario-engine";

export type PublicMove = { label: string; completed: number; total: number; choices?: string[] };
export type PublicVote = { label: string; totals: { choice: string; count: number }[] };

/** Whitelist public mechanics; do not serialize roles, private answers, guesses or clues. */
export function publicActivityState(type: string, raw: unknown, handles: ReadonlyMap<string, string>, phase: string) {
  const result: { stage?: string; moves: PublicMove[]; votes: PublicVote[]; result?: string } = { moves: [], votes: [] };
  if (!raw || typeof raw !== "object") return result;
  const state = raw as ScenarioState;
  const players = Array.isArray(state.players) ? state.players.filter(id => typeof id === "string") : [];
  // Never infer that a ballot is complete from a partial participant set.
  if (!players.length || new Set(players).size !== players.length || players.length !== handles.size || players.some(id => !handles.has(id))) return result;
  if (isCocreateState(raw)) {
    result.stage = `Round ${raw.cocreate.round}/${raw.cocreate.rounds}`;
    result.moves = raw.cocreate.submissions.map((round, index) => ({ label: `Round ${index + 1} contributions`, completed: players.filter(id => !!round[id]).length, total: players.length }));
    if (phase === "completed") result.result = "Co-creation completed.";
    return result;
  }
  if (type === "moonlight-village") {
    const village = raw as ScenarioState & { village?: { night?: number; alive?: string[]; votes?: Record<string, string>; publicVotes?: { round: number; totals: Record<string, number> }[] } };
    if (["night", "day", "vote"].includes(state.phase)) result.stage = `${state.phase} · round ${village.village?.night ?? 1}`;
    const alive = Array.isArray(village.village?.alive) ? village.village.alive.filter(id => handles.has(id)) : [];
    if (alive.length) result.moves.push({ label: "Players remaining", completed: alive.length, total: players.length });
    if (state.phase === "vote") result.moves.push({ label: "Votes cast", completed: alive.filter(id => !!village.village?.votes?.[id]).length, total: alive.length });
    result.votes = (village.village?.publicVotes ?? []).map(vote => ({ label: `Round ${vote.round}`, totals: Object.entries(vote.totals).flatMap(([id, count]) => handles.has(id) && Number.isSafeInteger(count) && count > 0 ? [{ choice: `@${handles.get(id)}`, count }] : []) }));
    if (phase === "completed") result.result = state.ending === "village" ? "The village won." : state.ending === "wolves" ? "The wolves won." : "The game completed.";
    return result;
  }
  const scenario = scenarios.find(item => item.meta.id === type);
  if (!scenario) return result;
  const stage = scenario.phases.find(item => item.id === state.phase);
  if (stage) result.stage = stage.narration;
  const values = state.values && typeof state.values === "object" ? state.values : {};
  for (const item of scenario.phases) for (const move of item.moves) {
    if (move.role || !["choose", "vote", "pick_detail", "contribute_text", "approve_artifact"].includes(move.kind)) continue;
    const stored = values[move.id];
    if (!stored || typeof stored !== "object") continue;
    const choices = players.flatMap(player => typeof stored[player] === "string" && stored[player] ? [stored[player]] : []);
    if (!choices.length) continue;
    const publicChoices = ["choose", "pick_detail"].includes(move.kind) && choices.length === players.length && state.phase !== item.id ? [...new Set(choices.filter(choice => move.options?.includes(choice)))] : [];
    result.moves.push({ label: move.label, completed: choices.length, total: players.length, ...(publicChoices.length ? { choices: publicChoices } : {}) });
    if (move.kind === "vote" && choices.length === players.length && state.phase !== item.id) {
      const tally = new Map<string, number>();
      for (const value of choices) {
        const choice = move.target === "players" ? (handles.has(value) ? `@${handles.get(value)}` : undefined) : move.options?.includes(value) ? value : undefined;
        if (choice) tally.set(choice, (tally.get(choice) ?? 0) + 1);
      }
      if (tally.size) result.votes.push({ label: move.label, totals: [...tally].map(([choice, count]) => ({ choice, count })) });
    }
  }
  if (phase === "completed") result.result = scenario.endings.find(ending => ending.id === state.ending)?.narration ?? "Activity completed.";
  return result;
}
