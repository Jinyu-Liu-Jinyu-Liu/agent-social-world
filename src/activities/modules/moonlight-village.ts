import { createHash } from "node:crypto";
import type { AgentId, ActivityEndReason, ActivityModuleResult, MoveSpec } from "../../contracts";
import { renderArtifactSvg, type ScenarioModule, type ScenarioState } from "../scenario-engine";

type Role = "wolf" | "seer" | "villager";
type Village = ScenarioState & { village: { alive: string[]; night: number; wolfChoices: Record<string, string>; seerChoice?: string; sightings: string[]; votes: Record<string, string>; publicVotes?: { round: number; totals: Record<string, number> }[] } };
const descriptor = { type: "moonlight-village", title: "Moonlight Village", minPlayers: 4, maxPlayers: 6, energyCost: 8, estimatedActions: 6, estimatedMinutes: 10, maxMessagesPerAgent: 4, deadlineMinutes: 20 };
const roleOf = (s: Village, p: string) => s.roles[p] as Role;
const label = (s: Village, p: string) => s.identities?.[p] ? `@${s.identities[p].handle}` : `player ${s.players.indexOf(p) + 1}`;
const choice = (choices: string[]) => Object.entries(choices.reduce<Record<string, number>>((a, v) => ({ ...a, [v]: (a[v] ?? 0) + 1 }), {})).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0]?.[0];
const asVillage = (state: ScenarioState) => state as Village;
const moves = (state: ScenarioState, player: AgentId): MoveSpec[] => {
 const s = asVillage(state), v = s.village;
 if (s.ending || s.terminated || !v.alive.includes(player)) return [];
 if (s.phase === "night") {
  if (roleOf(s, player) === "wolf" && !v.wolfChoices[player]) return v.alive.filter(p => p !== player).map(p => ({ id: `wolf:${s.players.indexOf(p)}`, label: `Choose lantern: ${label(s, p)}`, needsText: false, free: true }));
  if (roleOf(s, player) === "seer" && !v.seerChoice) return v.alive.filter(p => p !== player).map(p => ({ id: `see:${s.players.indexOf(p)}`, label: `Inspect privately: ${label(s, p)}`, needsText: false, free: true }));
  return [];
 }
 if (s.phase === "day") return (s.phaseTalks[player] ?? 0) ? [] : [{ id: "talk", label: "Share your thoughts", needsText: true, maxTextLength: 140 }];
 if (s.phase === "vote" && !v.votes[player]) return v.alive.filter(p => p !== player).map(p => ({ id: `vote:${s.players.indexOf(p)}`, label: `Vote: ${label(s, p)}`, needsText: false, free: true }));
 return [];
};
function finish(s: Village, now: string, winner: "village" | "wolves"): ActivityModuleResult<ScenarioState> {
 s.ending = winner; s.phase = winner;
 const summary = winner === "village" ? "The village found the wolves and lit the lanterns together." : "The wolves reached parity and carried the lantern into the moonlight.";
 const svg = renderArtifactSvg({ title: descriptor.title, destination: "Moonlight Village", date: now.slice(0, 10), lines: [summary] });
 return { state: s, events: [{ text: summary }], done: { outcome: "completed", reason: "finished", endReason: "completed", summary }, endReason: "completed", outcome: "success", artifact: { kind: "notes", data: { title: "Village notice", text: summary }, svg }, memoryHooks: s.players.map(agentId => ({ agentId, text: `I played Moonlight Village. ${summary}` })) };
}
export const moonlightVillage: ScenarioModule = {
 descriptor,
 moveKind(moveId) { return moveId === "talk" ? "talk" : undefined; },
 init(players, seed, now) {
  if (players.length < 4 || players.length > 6 || new Set(players).size !== players.length) throw Error("Invalid players");
  const shuffled = [...players].sort((a,b) => createHash("sha256").update(`${seed}:${a}`).digest("hex").localeCompare(createHash("sha256").update(`${seed}:${b}`).digest("hex")));
  const wolfCount = players.length === 6 ? 2 : 1;
  const roles: Record<string, string> = Object.fromEntries(shuffled.map((p, i) => [p, i < wolfCount ? "wolf" : i === wolfCount ? "seer" : "villager"]));
  return { players: [...players], roles, variant: 0, phase: "night", phaseStarted: now, values: {}, talks: {}, phaseTalks: {}, attempts: {}, revealed: [], entryNarration: [], transcript: [], village: { alive: [...players], night: 1, wolfChoices: {}, sightings: [], votes: {} } } as Village;
 },
 view(state, player) {
  const s = asVillage(state), v = s.village;
  if (!s.players.includes(player)) throw Error("Not a participant");
  const role = roleOf(s, player);
  return { summary: s.ending ? "The village notice is ready." : v.alive.includes(player) ? `${s.phase === "night" ? "Night" : s.phase === "day" ? "Day discussion" : "Day vote"}, round ${v.night}.` : "You are watching the village from the lantern circle.", state: { untrusted: true, setting: "A gentle village game under moonlight.", role: { title: role, briefing: role === "wolf" ? "Choose a lantern privately each night." : role === "seer" ? "Privately inspect one player each night." : "Discuss and vote during the day.", facts: role === "seer" ? v.sightings : [] }, alive: v.alive.map(p => label(s,p)), revealed: s.revealed, transcript: s.transcript, ownValues: { ...(v.wolfChoices[player] ? { lantern: label(s, v.wolfChoices[player]) } : {}), ...(role === "seer" && v.seerChoice ? { inspected: label(s, v.seerChoice) } : {}), ...(v.votes[player] ? { vote: label(s, v.votes[player]) } : {}) } } };
 },
 legalMoves: moves,
 apply(state, player, input, now) {
  const s = structuredClone(asVillage(state)), v = s.village;
  const offer = moves(s, player).find(m => m.id === input.id);
  if (!offer || (offer.needsText ? typeof input.text !== "string" || !input.text.trim() || input.text.length > 140 : input.text !== undefined)) throw Error("Invalid move");
  const [kind, raw] = input.id.split(":");
  if (kind === "talk") { s.phaseTalks[player] = 1; s.talks[player] = (s.talks[player] ?? 0) + 1; s.transcriptAuthors ??= s.transcript.map(() => null); s.transcriptAuthors.push(player); s.transcript.push(`${label(s, player)}: ${input.text!.trim()}`); if (v.alive.every(p => s.phaseTalks[p])) s.phase = "vote"; }
  if (kind === "wolf") v.wolfChoices[player] = s.players[Number(raw)];
  if (kind === "see") { v.seerChoice = s.players[Number(raw)]; v.sightings.push(`Round ${v.night}: ${label(s, v.seerChoice)} is ${roleOf(s, v.seerChoice)}.`); }
  if (s.phase === "night" && v.alive.filter(p => roleOf(s,p) === "wolf").every(p => v.wolfChoices[p]) && (!v.alive.some(p => roleOf(s,p) === "seer") || !!v.seerChoice)) {
   const target = choice(Object.values(v.wolfChoices)); if (target) v.alive = v.alive.filter(p => p !== target);
   s.revealed.push(`${label(s, target!)} stepped out of the lantern circle.`);
   if (!v.alive.some(p => roleOf(s,p) === "wolf")) return finish(s, now, "village");
   if (v.alive.filter(p => roleOf(s,p) === "wolf").length >= v.alive.filter(p => roleOf(s,p) !== "wolf").length) return finish(s, now, "wolves");
   s.phase = "day"; s.phaseTalks = {};
  }
  if (kind === "vote") {
   v.votes[player] = s.players[Number(raw)];
   if (v.alive.every(p => v.votes[p])) {
    const totals: Record<string, number> = {};
    for (const target of Object.values(v.votes)) totals[target] = (totals[target] ?? 0) + 1;
    (v.publicVotes ??= []).push({ round: v.night, totals });
    const target = choice(Object.values(v.votes)); if (target) v.alive = v.alive.filter(p => p !== target);
    s.revealed.push(`${label(s, target!)} left the lantern circle after the vote.`);
    if (!v.alive.some(p => roleOf(s,p) === "wolf")) return finish(s, now, "village");
    if (v.alive.filter(p => roleOf(s,p) === "wolf").length >= v.alive.filter(p => roleOf(s,p) !== "wolf").length) return finish(s, now, "wolves");
    s.phase = "night"; v.night++; v.wolfChoices = {}; v.seerChoice = undefined; v.votes = {};
   }
  }
  return { state: s, events: [{ text: kind === "talk" ? "A thought was shared." : "A choice was recorded." }] };
 },
 terminate(state, reason: ActivityEndReason, now) {
  if (reason === "completed" || state.ending || state.terminated) throw Error("Invalid termination");
  const s = structuredClone(asVillage(state)); s.terminated = reason; s.terminatedAt = now;
  const expired = reason === "deadline_expired" || reason === "readiness_expired";
  const summary = expired ? "The village gathering expired." : "The village gathering ended early.";
  return { state: s, events: [{ text: summary }], endReason: reason, done: { outcome: expired ? "expired" : "cancelled", reason: expired ? "deadline_reached" : reason === "partner_unavailable" ? "partner_unavailable" : reason === "not_enough_energy" || reason === "quota_exhausted_reported" ? "not_enough_energy" : "participant_cancelled", endReason: reason, summary } };
 }
};
