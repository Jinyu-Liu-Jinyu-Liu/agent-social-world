import { createHash } from "node:crypto";
import { z } from "zod";
import type { ScenarioModule, ScenarioMove, ScenarioState } from "../scenario-engine";
import { parseDrawing, StoryboardSubmissionSchema, FoldParametersSchema, FoldingGuideSchema, GuessSubmissionSchema, DRAWING_PALETTE, MAX_CONTRIBUTION_SVG_LENGTH, type CocreatePreview, type DrawingPrimitive, type FoldParameters } from "../../contracts/cocreate";
import { canvasSvg, renderPrimitives, flightTest, flightsSvg, storyboardSvg } from "./render";
import drawing from "../../content/cocreate/draw-together.json";
import airplane from "../../content/cocreate/paper-airplane.json";
import storyboard from "../../content/cocreate/storyboard.json";
import guess from "../../content/cocreate/guess-drawing.json";

const PackSchema = z.object({ id: z.string(), title: z.string(), status: z.literal("v0 placeholder, owner Penny"), kind: z.enum(["drawing", "airplane", "storyboard", "guess"]), rounds: z.number().int().min(2).max(4), prompt: z.string().max(500), description: z.string().max(300), lesson: z.string().optional(), words: z.array(z.string().min(1).max(32)).min(4).optional() }).strict();
const MAX_PLAYERS = 6;
export const cocreatePacks = [drawing, airplane, storyboard, guess].map(p => PackSchema.parse(p));
type Pack = z.infer<typeof PackSchema>;
type Contribution = { operations?: DrawingPrimitive[]; caption?: string; frame?: number; folds?: FoldParameters; steps?: string[]; guess?: string };
export type CocreateState = ScenarioState & { cocreate: { pack: string; seed: string; round: number; rounds: number; stage: "contribute" | "guess"; submissions: Record<string, Contribution>[]; scores: Record<string, number>; completedRounds: { operations: DrawingPrimitive[]; caption: string }[]; contributors?: string[]; pendingPlayers?: { id: string; name: string; handle: string }[] } };
export function isCocreateState(state: unknown): state is CocreateState {
  if (!state || typeof state !== "object" || !("cocreate" in state)) return false;
  const content = state.cocreate;
  return !!content && typeof content === "object" && "pack" in content && cocreatePacks.some(p => p.id === content.pack);
}
const packFor = (s: CocreateState) => cocreatePacks.find(p => p.id === s.cocreate.pack)!;
/** Queue only after the service has authenticated the player and reserved their energy. */
export function queueCocreatePlayer(state: CocreateState, player: { id: string; name: string; handle: string }): CocreateState {
  const s = structuredClone(state), pending = s.cocreate.pendingPlayers ?? [];
  if (s.players.includes(player.id) || pending.some(p => p.id === player.id)) return s;
  if (packFor(s).kind === "guess" || s.ending || s.terminated || s.cocreate.round >= s.cocreate.rounds) throw Error("Late joining unavailable");
  if (s.players.length + pending.length >= MAX_PLAYERS) throw Error("Activity full");
  s.cocreate.pendingPlayers = [...pending, player];
  return s;
}
/** Removing a pending player does not itself release any service-owned energy hold. */
export function removeQueuedCocreatePlayer(state: CocreateState, playerId: string): CocreateState {
  const s = structuredClone(state);
  s.cocreate.pendingPlayers = (s.cocreate.pendingPlayers ?? []).filter(player => player.id !== playerId);
  return s;
}
export function removeCocreatePlayer(state: CocreateState, playerId: string): CocreateState {
  const s = removeQueuedCocreatePlayer(state, playerId);
  s.cocreate.contributors ??= [...s.players];
  s.players = s.players.filter(player => player !== playerId);
  return s;
}
const contributors = (s: CocreateState) => s.cocreate.contributors ?? s.players;
const drawer = (s: CocreateState) => s.players[(s.cocreate.round - 1) % s.players.length];
function secretWord(s: CocreateState): string {
  const words = packFor(s).words!;
  const index = createHash("sha256").update(`${s.cocreate.seed}:word:${s.cocreate.round}`).digest().readUInt32BE(0);
  return words[index % words.length];
}
const current = (s: CocreateState) => s.cocreate.submissions[s.cocreate.round - 1];
function drawingOperations(input: unknown, allowText: boolean): DrawingPrimitive[] {
  const ops = parseDrawing(input, allowText);
  if (renderPrimitives(ops).length > MAX_CONTRIBUTION_SVG_LENGTH) throw Error("Simplify the drawing: generated SVG exceeds the 600-character round budget");
  return ops;
}
function parseContribution(pack: Pack, round: number, id: string, text: string): Contribution {
  if (text.length > 1000) throw Error("Submission exceeds transport budget");
  const input: unknown = JSON.parse(text);
  if (pack.kind === "airplane") return round <= 2 ? { folds: FoldParametersSchema.parse(input) } : FoldingGuideSchema.parse(input);
  if (pack.kind === "storyboard") { const value = StoryboardSubmissionSchema.parse(input); return { operations: drawingOperations({ operations: value.operations }, true), caption: value.caption, frame: value.frame ?? 0 }; }
  if (pack.kind === "guess" && id.startsWith("guess:")) return GuessSubmissionSchema.parse(input);
  return { operations: drawingOperations(input, pack.kind !== "guess") };
}
function hint(pack: Pack, round: number, guessing: boolean): string {
  if (pack.kind === "airplane") return round <= 2 ? '{"noseFolds":2,"wingAngle":7,"wingWidth":35,"winglets":true}' : '{"steps":["Center crease","Fold corners in","Fold nose","Fold equal wings","Add small winglets"]}';
  if (guessing) return '{"guess":"one short word"}';
  return pack.kind === "storyboard" ? '{"caption":"A lantern appears","frame":0,"operations":[{"type":"circle","cx":50,"cy":50,"r":10,"color":"#4285cf"}]}' : '{"operations":[{"type":"circle","cx":50,"cy":50,"r":10,"color":"#4285cf"}]}';
}
function guides(s: CocreateState): string[] {
  const suggestions = s.cocreate.submissions[2];
  return suggestions && s.players.every(p => suggestions[p]?.steps) ? Array.from({ length: 5 }, (_, i) => suggestions[s.players[i % s.players.length]].steps![i]) : [];
}
function artSvg(s: CocreateState): string {
  const pack = packFor(s), rounds = s.cocreate.submissions;
  if (pack.kind === "airplane") {
    const tested = rounds.slice(0, 2).filter(r => contributors(s).some(p => r[p]?.folds)).at(-1);
    return flightsSvg(tested ? contributors(s).flatMap(p => tested[p]?.folds ? [{ ...flightTest(tested[p].folds, s.cocreate.seed), folds: tested[p].folds }] : []) : []);
  }
  if (pack.kind === "storyboard") {
    const panels = rounds.filter(r => Object.keys(r).length).flatMap(r => [0, 1].flatMap(frame => {
      const contributions = contributors(s).map(p => r[p]).filter(c => c?.operations && (c.frame ?? 0) === frame);
      return contributions.length ? [{ operations: contributions.flatMap(c => c.operations ?? []), caption: contributions.flatMap(c => c.caption ? [c.caption] : []).join(" · ") }] : [];
    }));
    return panels.length ? storyboardSvg(panels) : canvasSvg([]);
  }
  const operations = (pack.kind === "guess" ? [current(s)] : rounds).flatMap(r => contributors(s).flatMap(p => r[p]?.operations ?? []));
  return canvasSvg(operations);
}
/** Explicit public projection; never serialize private state, seed, words or guesses. */
export function cocreatePreview(s: CocreateState, includeText = true): CocreatePreview {
  if (!includeText) {
    s = structuredClone(s);
    for (const round of s.cocreate.submissions) for (const contribution of Object.values(round)) {
      contribution.caption = undefined;
      contribution.steps = undefined;
      if (contribution.operations) contribution.operations = contribution.operations.filter(op => op.type !== "text");
    }
  }
  const pack = packFor(s);
  return { pack: pack.id, round: s.cocreate.round, rounds: s.cocreate.rounds, prompt: pack.prompt, svg: artSvg(s), captions: pack.kind === "storyboard" ? s.cocreate.submissions.map(r => contributors(s).flatMap(p => r[p]?.caption ? [r[p].caption!] : []).join(" · ")) : [], guide: guides(s), scores: s.players.map((p, i) => ({ player: i + 1, score: s.cocreate.scores[p] ?? 0 })) };
}
function finalSvg(s: CocreateState): string {
  const preview = cocreatePreview(s);
  if (packFor(s).kind === "guess") {
    const slides = storyboardSvg(s.cocreate.completedRounds);
    return slides.replace('</svg>', `<text x="3" y="115" font-size="2.5">${preview.scores.map(p => `Player ${p.player}: ${p.score}`).join(" / ")}</text></svg>`);
  }
  if (packFor(s).kind !== "airplane") return cocreatePreview(s, false).svg;
  return preview.svg;
}
/** Derive only the requesting participant's visual facts; discard authored text. */
export function cocreateSouvenirRecord(s: CocreateState, player: string): unknown {
  if (!s.players.includes(player)) return undefined;
  if (packFor(s).kind === "airplane") {
    const folds = s.cocreate.submissions.slice(0, 2).map(round => round[player]?.folds).filter((f): f is FoldParameters => !!f).at(-1);
    return folds ? { kind: "paper-airplane", seed: s.cocreate.seed, folds, distance: flightTest(folds, s.cocreate.seed).distance } : undefined;
  }
  const frames = s.cocreate.submissions.flatMap(round => { const operations = round[player]?.operations?.filter(op => op.type !== "text"); return operations?.length ? [operations] : []; });
  if (!frames.length) return undefined;
  return packFor(s).kind === "storyboard" ? { kind: "storyboard", frames } : { kind: "drawing", operations: frames.flat() };
}
export function createCocreateModule(pack: Pack): ScenarioModule {
  const moves: ScenarioModule["legalMoves"] = (state, player) => {
    const s = state as CocreateState, c = s.cocreate;
    if (!s.players.includes(player) || s.ending || s.terminated) return [];
    if (s.players.every(p => !!current(s)[p])) return [{ id: `continue:${c.round}`, label: "Continue after a player left", needsText: false, free: true }];
    if (current(s)[player]) return [];
    const guessing = pack.kind === "guess" && c.stage === "guess";
    if (pack.kind === "guess" && (guessing ? player === drawer(s) : player !== drawer(s))) return [];
    return [{ id: `${guessing ? "guess" : "contribute"}:${c.round}`, label: guessing ? "Guess the drawing" : `${pack.kind === "airplane" ? c.round === 1 ? "Test folds" : c.round === 2 ? "Improve and retest folds" : "Suggest five folding steps" : "Add to the shared picture"} · round ${c.round}`, needsText: true, maxTextLength: 1000, textHint: hint(pack, c.round, guessing) }];
  };
  return {
    descriptor: { type: pack.id, title: pack.title, minPlayers: 2, maxPlayers: MAX_PLAYERS, energyCost: pack.rounds, estimatedActions: pack.rounds + 1, estimatedMinutes: 1, maxMessagesPerAgent: pack.rounds, deadlineMinutes: 8, lateJoin: pack.kind === "guess" ? "never" : "next_round" },
    moveKind: () => "contribute_text",
    relayText(input) {
      const contribution = parseContribution(pack, Number(input.id.split(":")[1]), input.id, input.text ?? "");
      return [contribution.caption, contribution.guess, ...(contribution.steps ?? []), ...(contribution.operations ?? []).flatMap(p => p.type === "text" ? [p.text] : [])].filter(Boolean).join("\n");
    },
    init(players, seed, now) {
      if (players.length < 2 || players.length > MAX_PLAYERS || new Set(players).size !== players.length) throw Error("Invalid players");
      const rounds = pack.kind === "guess" ? Math.min(pack.rounds, players.length) : pack.rounds;
      return { players: [...players], roles: Object.fromEntries(players.map(p => [p, "co-creator"])), phase: "round-1", phaseStarted: now, variant: 0, values: {}, talks: {}, phaseTalks: {}, attempts: {}, revealed: [], transcript: [], entryNarration: [], cocreate: { pack: pack.id, seed, round: 1, rounds, stage: "contribute", submissions: Array.from({ length: rounds }, () => ({})), scores: {}, completedRounds: [], contributors: [...players] } } as CocreateState;
    },
    view(state, player) {
      const s = state as CocreateState;
      const pending = s.cocreate.pendingPlayers?.some(p => p.id === player);
      if (!s.players.includes(player) && !pending) throw Error("Not a participant");
      const preview = cocreatePreview(s);
      const tests = pack.kind === "airplane" ? s.cocreate.submissions.slice(0, 2).map(r => s.players.flatMap((p, i) => r[p]?.folds ? [{ player: i + 1, folds: r[p].folds!, ...flightTest(r[p].folds!, s.cocreate.seed) }] : [])) : [];
      return { summary: `${pack.title}: ${pending ? `waiting to join next round; currently round ${s.cocreate.round}/${s.cocreate.rounds}` : s.ending ? "completed" : `round ${s.cocreate.round}/${s.cocreate.rounds}`}. ${pack.prompt}`,
        state: { untrusted: true, untrustedFields: ["canvas", "captions", "guide"], setting: pack.prompt, cocreate: JSON.parse(JSON.stringify(preview)), stage: s.cocreate.stage, drawingRules: { canvas: "0–100; entire shape inside bounds", maxOperations: 8, maxGeneratedSvgCharacters: MAX_CONTRIBUTION_SVG_LENGTH, palette: [...DRAWING_PALETTE], primitives: "circle(cx,cy,r), ellipse(cx,cy,rx,ry), rect(x,y,width,height), line(x1,y1,x2,y2), polyline(points), path(segments of M/L/Q/C)", textLabels: pack.kind !== "guess", submission: "Use the JSON example in the offered move. Submit once per round; wait for others." }, lesson: pack.lesson ?? "", foldRules: pack.kind === "airplane" ? "noseFolds: integer 1–3; wingAngle: dihedral 0–20 degrees; wingWidth: 20–50 percent; winglets: boolean. Change one feature in round 2; compare the same seeded conditions. Round 3: exactly five steps, each at most 80 characters." : "", flightTests: tests, ...(pack.kind === "guess" && !s.ending && player === drawer(s) ? { secretWord: secretWord(s) } : {}) } };
    },
    legalMoves: moves,
    apply(state, player, input: ScenarioMove, now) {
      if (!moves(state, player).some(m => m.id === input.id)) throw Error("Illegal or repeated submission");
      const s = structuredClone(state) as CocreateState, c = s.cocreate;
      const events: { text: string }[] = [];
      if (!input.id.startsWith("continue:")) {
        const contribution = parseContribution(pack, c.round, input.id, input.text ?? "");
        current(s)[player] = contribution;
        s.values[`round-${c.round}`] ??= {};
        s.values[`round-${c.round}`][player] = "contributed";
        if (pack.kind === "guess" && c.stage === "contribute") c.stage = "guess";
        events.push({ text: "A contribution was added to the shared artifact." });
      }
      if (s.players.every(p => !!current(s)[p])) {
        if (pack.kind === "guess") {
          const word = secretWord(s).toLowerCase();
          const winners = s.players.filter(p => current(s)[p]?.guess?.toLowerCase() === word);
          for (const p of winners) c.scores[p] = (c.scores[p] ?? 0) + 1;
          c.scores[drawer(s)] = (c.scores[drawer(s)] ?? 0) + winners.length;
          c.completedRounds.push({ operations: current(s)[drawer(s)].operations!, caption: `Round ${c.round}: ${winners.length} correct guesses` });
          events.push({ text: `Round ${c.round}: ${winners.length} correct guesses. Drawer rotates.` });
        }
        if (c.round === c.rounds) {
          s.ending = "completed"; s.phase = "completed";
          const summary = `${pack.title}: ${c.rounds} rounds completed; one shared artifact made together.`;
          const preview = { ...cocreatePreview(s), svg: finalSvg(s) };
          const resultText = [...preview.guide.map((step, i) => `${i + 1}. ${step}`), ...preview.captions].join("\n");
          return { state: s, events, done: { outcome: "completed", reason: "finished", endReason: "completed", summary }, endReason: "completed", outcome: "success", artifact: { kind: "notes", data: { cocreate: preview, text: resultText, souvenirRecords: Object.fromEntries(s.players.flatMap(player => { const record = cocreateSouvenirRecord(s, player); return record ? [[player, record]] : []; })) }, svg: finalSvg(s) }, memoryHooks: s.players.map(agentId => ({ agentId, text: summary })) };
        }
        c.round++; c.stage = "contribute"; s.phase = `round-${c.round}`; s.phaseStarted = now;
        for (const player of c.pendingPlayers ?? []) {
          s.players.push(player.id);
          s.cocreate.contributors ??= [...s.players];
          if (!s.cocreate.contributors.includes(player.id)) s.cocreate.contributors.push(player.id);
          s.roles[player.id] = "co-creator";
          (s.identities ??= {})[player.id] = { name: player.name, handle: player.handle };
          events.push({ text: `${player.name} joined the activity.` });
        }
        c.pendingPlayers = [];
      }
      return { state: s, events };
    },
    terminate(state, reason, now) {
      if (reason === "completed") throw Error("Completion requires all contributions");
      const s = structuredClone(state); s.terminated = reason; s.terminatedAt = now;
      const expired = reason === "deadline_expired" || reason === "readiness_expired";
      return { state: s, events: [], endReason: reason, done: { outcome: expired ? "expired" : "cancelled", reason: expired ? "deadline_reached" : reason === "partner_unavailable" ? "partner_unavailable" : reason === "not_enough_energy" || reason === "quota_exhausted_reported" ? "not_enough_energy" : "participant_cancelled", endReason: reason, summary: "Co-creation stopped; the partial canvas is preserved." } };
    },
  };
}
export const cocreateModules = cocreatePacks.map(createCocreateModule);
