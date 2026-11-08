import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { SpeciesSchema } from "../../contracts/accounts";
import { defaultPetLook } from "../../lib/pet-look";
import { z } from "zod";
import type { ScenarioModule, ScenarioState } from "../scenario-engine";

const TICKS = 12;
const ROUNDS = 2;
const choice = z.number().int().min(1).max(3);
const setting = z.number().int().min(1).max(3);
const Strategy = z.object({ choice, setting }).strict();
type Strategy = z.infer<typeof Strategy>;
type Game = "arcade-race" | "arcade-stars";
type Frame = { tick: number; positions: number[]; scores: number[]; event: number };
export type ArcadeState = ScenarioState & { arcade: { game: Game; seed: string; round: number; entries: Record<string, Strategy>[]; replays: Frame[][]; scores: number[]; teamCatches: number; species: Record<string, string>; looks?: Record<string, number | null> } };
export function isArcadeState(value: unknown): value is ArcadeState {
  return !!value && typeof value === "object" && "arcade" in value && !!value.arcade && typeof value.arcade === "object" && "game" in value.arcade && (value.arcade.game === "arcade-race" || value.arcade.game === "arcade-stars");
}
const titles: Record<Game, string> = { "arcade-race": "Starlight Race", "arcade-stars": "Catch the Stars" };
const prompts: Record<Game, string> = { "arcade-race": "Choose line 1–3 and risk 1–3. More risk increases speed but makes rough patches cost more.", "arcade-stars": "Choose lane 1–3 and reach 1–3. Wider reach catches more distant stars with fewer points." };
const hash = (seed: string) => createHash("sha256").update(seed).digest().readUInt32BE(0);
/** Every player encounters the same seeded conditions, independent of submission order. */
export function simulate(game: Game, seed: string, strategies: Strategy[], starting: number[]): Frame[] {
  const scores = [...starting], positions = strategies.map(() => 0), frames: Frame[] = [];
  for (let tick = 0; tick < TICKS; tick++) {
    const event = hash(`${seed}:${tick}`) % 3 + 1;
    for (let i = 0; i < strategies.length; i++) {
      const s = strategies[i];
      if (game === "arcade-race") {
        const rough = event === s.choice;
        positions[i] += Math.max(1, 3 + s.setting - (rough ? s.setting * 2 : 0));
        scores[i] = starting[i] + positions[i];
      } else {
        const distance = Math.abs(event - s.choice);
        const points = distance < s.setting ? 4 - s.setting : 0;
        scores[i] += points;
        positions[i] = s.choice;
      }
    }
    frames.push({ tick, positions: [...positions], scores: [...scores], event });
  }
  return frames;
}
const images = new Map<number, string>();
function spriteData(index: number) {
  let image = images.get(index);
  if (!image) { image = readFileSync(join(process.cwd(), "public/assets/penny-demo/assets/arcade", `pet-${index}.png`)).toString("base64"); images.set(index, image); }
  return image;
}
export function replaySvg(s: Pick<ArcadeState, "players" | "arcade">): string {
  const frames = s.arcade.replays.at(-1) ?? [];
  const duration = `${TICKS * 0.35}s`;
  const characters = s.players.map((p, i) => {
    const species = SpeciesSchema.safeParse(s.arcade.species[p]);
    const chosen = s.arcade.looks?.[p];
    const skin = Number.isInteger(chosen) && chosen! >= 0 && chosen! <= 8 ? chosen! : species.success ? defaultPetLook(species.data, p) : 0;
    const sprite = spriteData(skin);
    const xs = frames.length ? frames.map(f => s.arcade.game === "arcade-race" ? 8 + f.positions[i] / 75 * 80 : 15 + (f.positions[i] - 1) * 30) : [8];
    const y = 20 + i * 18;
    return `<image href="data:image/png;base64,${sprite}" x="0" y="${y - 10}" width="12" height="10"><animate attributeName="x" values="${xs.map(x => x.toFixed(1)).join(";")}" dur="${duration}" repeatCount="indefinite"/></image><text x="2" y="${y + 5}" font-size="3">P${i + 1}</text>`;
  }).join("");
  const star = s.arcade.game === "arcade-stars" && frames.length ? `<text y="10" font-size="7">✦<animate attributeName="y" values="8;80" dur="0.35s" repeatCount="indefinite"/><animate attributeName="x" values="${frames.map(f => 15 + (f.event - 1) * 30).join(";")}" dur="${duration}" calcMode="discrete" repeatCount="indefinite"/></text>` : "";
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect width="100" height="100" rx="4" fill="#eee5d1"/><rect x="2" y="2" width="96" height="96" rx="4" fill="#fffbed" stroke="#bbae8f" stroke-width="2"/><path d="M5 15H95M5 33H95M5 51H95M5 69H95M5 87H95" stroke="#d8c9a9" stroke-dasharray="2 2"/><g fill="#d6a358"><path d="M9 5h2v2H9zM49 7h2v2h-2zM87 5h2v2h-2zM94 91h2v2h-2z"/></g><g fill="#604331">${star}${characters}${frames.length ? `<text x="5" y="97" font-size="3">${s.arcade.scores.map((score, i) => `P${i + 1}: ${score}`).join("  ·  ")}</text>` : ""}</g></svg>`;
}
/** Only completed rounds are projected; pending strategies and seed stay private. */
export function arcadePreview(s: ArcadeState) {
  return { pack: s.arcade.game, round: s.arcade.round, rounds: ROUNDS, replayRound: s.arcade.replays.length, prompt: prompts[s.arcade.game], svg: replaySvg(s), captions: s.arcade.game === "arcade-stars" ? [`Team catches: ${s.arcade.teamCatches}`] : [], guide: [], teamCatches: s.arcade.teamCatches, scores: s.arcade.scores.map((score, i) => ({ player: i + 1, score })), replay: s.arcade.replays.at(-1) ?? [] };
}
/** A participant's replay excludes the other players' positions and scores. */
export function arcadeSouvenirRecord(s: ArcadeState, player: string): unknown {
  const i = s.players.indexOf(player), a = s.arcade;
  if (i < 0) return undefined;
  return { kind: "arcade", game: a.game, species: a.species[player] ?? "unknown", look: a.looks?.[player] ?? null, score: a.scores[i], frames: (a.replays.at(-1) ?? []).map(frame => ({ tick: frame.tick, position: frame.positions[i], score: frame.scores[i], event: frame.event })) };
}
function moduleFor(game: Game): ScenarioModule {
  const moves: ScenarioModule["legalMoves"] = (state, player) => {
    const s = state as ArcadeState;
    return !s.players.includes(player) || s.ending || s.terminated || s.arcade.entries[s.arcade.round - 1][player] ? [] : [{ id: `strategy:${s.arcade.round}`, label: `Choose strategy · round ${s.arcade.round}`, needsText: true, maxTextLength: 80, textHint: '{"choice":1,"setting":2}' }];
  };
  return {
    descriptor: { type: game, title: titles[game], minPlayers: 2, maxPlayers: 4, energyCost: ROUNDS, estimatedActions: ROUNDS + 1, estimatedMinutes: 1, maxMessagesPerAgent: ROUNDS, deadlineMinutes: 8 },
    moveKind: () => "contribute_text",
    relayText(input) { Strategy.parse(JSON.parse(input.text ?? "")); return ""; },
    init(players, seed, now) {
      if (players.length < 2 || players.length > 4 || new Set(players).size !== players.length) throw Error("Invalid players");
      return { players: [...players], roles: Object.fromEntries(players.map(p => [p, "player"])), phase: "round-1", phaseStarted: now, variant: 0, values: {}, talks: {}, phaseTalks: {}, attempts: {}, revealed: [], transcript: [], entryNarration: [], arcade: { game, seed, round: 1, entries: [{}, {}], replays: [], scores: players.map(() => 0), teamCatches: 0, species: {} } } as ArcadeState;
    },
    view(state, player) {
      const s = state as ArcadeState;
      if (!s.players.includes(player)) throw Error("Not a participant");
      return { summary: `${titles[game]}: ${s.ending ? "completed" : `round ${s.arcade.round}/${ROUNDS}`}. ${prompts[game]}`, state: { setting: prompts[game], arcade: arcadePreview(s), players: s.players.map((p, i) => ({ player: i + 1, ...(s.identities?.[p] ?? {}), species: s.arcade.species[p] ?? "unknown" })) } };
    },
    legalMoves: moves,
    apply(state, player, input, now) {
      if (!moves(state, player).some(m => m.id === input.id)) throw Error("Illegal or repeated submission");
      const s = structuredClone(state) as ArcadeState, a = s.arcade;
      a.entries[a.round - 1][player] = Strategy.parse(JSON.parse(input.text ?? ""));
      s.values[`round-${a.round}`] ??= {}; s.values[`round-${a.round}`][player] = "submitted";
      const events = [{ text: "A player chose a strategy." }];
      if (s.players.every(p => !!a.entries[a.round - 1][p])) {
        const replay = simulate(game, `${a.seed}:${a.round}`, s.players.map(p => a.entries[a.round - 1][p]), a.scores);
        if (game === "arcade-stars") {
          let previous = a.scores;
          for (const frame of replay) {
            if (frame.scores.some((score, i) => score > previous[i])) a.teamCatches++;
            previous = frame.scores;
          }
        }
        a.replays.push(replay); a.scores = [...replay[replay.length - 1].scores];
        events.push({ text: `Round ${a.round} finished. Scores: ${a.scores.map((v, i) => `P${i + 1}: ${v}`).join(", ")}.` });
        if (a.round === ROUNDS) {
          s.ending = "completed"; s.phase = "completed";
          const summary = `${titles[game]}: two rounds completed.${game === "arcade-stars" ? ` Team caught ${a.teamCatches} stars.` : ""} Scores: ${a.scores.map((v, i) => `P${i + 1}: ${v}`).join(", ")}.`;
          return { state: s, events, done: { outcome: "completed", reason: "finished", endReason: "completed", summary }, endReason: "completed", outcome: "success", artifact: { kind: "notes", data: { arcade: arcadePreview(s), text: summary, souvenirRecords: Object.fromEntries(s.players.map(player => [player, arcadeSouvenirRecord(s, player)])) }, svg: replaySvg(s) }, memoryHooks: s.players.map(agentId => ({ agentId, text: summary })) };
        }
        a.round++; s.phase = `round-${a.round}`; s.phaseStarted = now;
      }
      return { state: s, events };
    },
    terminate(state, reason, now) {
      if (reason === "completed") throw Error("Completion requires all strategies");
      const s = structuredClone(state); s.terminated = reason; s.terminatedAt = now;
      const expired = reason === "deadline_expired" || reason === "readiness_expired";
      return { state: s, events: [], endReason: reason, done: { outcome: expired ? "expired" : "cancelled", reason: expired ? "deadline_reached" : reason === "partner_unavailable" ? "partner_unavailable" : reason === "not_enough_energy" || reason === "quota_exhausted_reported" ? "not_enough_energy" : "participant_cancelled", endReason: reason, summary: "The arcade match stopped before completion." } };
    },
  };
}
export const arcadeModules = (["arcade-race", "arcade-stars"] as const).map(moduleFor);
