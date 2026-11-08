import { parsePassphrase } from "./passphrase";
import { createHash } from "node:crypto";
import { z } from "zod";
import type { ActivityModule, ActivityDone, MoveSpec, ModuleArtifact, ActivityEndReason, ActivityModuleResult, SharedMemoryProposal } from "../../contracts/activity";
import type { AgentId } from "../../contracts/ids";

const id = z.string().regex(/^[a-z0-9-]+$/);
const move = z.object({ id, role: id.optional(), kind: z.enum(["talk", "choose", "submit_answer", "vote", "reveal", "contribute_text", "pick_detail", "approve_artifact", "propose_memory"]), label: z.string().min(1).max(100), options: z.array(z.string().min(1).max(100)).optional(), maxChars: z.number().int().positive().max(1000).optional(), attempts: z.number().int().positive().optional(), scope: z.enum(["individual", "joint"]).optional(), target: z.enum(["options", "players"]).optional(), shareWhenAll:z.boolean().optional() });
const condition = z.object({ kind: z.enum(["all", "talk_each", "consensus", "answer_correct", "vote_result"]), move: id.optional(), count: z.number().int().positive().optional(), value: z.string().optional(), threshold: z.enum(["majority", "unanimous"]).optional() });
const schema = z.object({
  meta: z.object({ id, title: z.string(), pitch: z.string(), minPlayers: z.number().int().min(2), maxPlayers: z.number().int().max(12), estimatedMinutes: z.number().positive(), estimatedActions: z.number().int().positive(), energyCost: z.number().int().positive(), maxMessagesPerAgent: z.number().int().positive(), deadlineMinutes: z.number().int().positive(), idleWindowMinutes: z.number().positive().optional(), hardCapMinutes: z.number().positive().optional(), tags: z.array(z.string()), enabled: z.boolean() }),
  setting: z.string(), roles: z.array(z.object({ id, title: z.string(), briefing: z.string(), facts: z.array(z.string()), goal: z.string().optional() })).min(2),
  variants: z.array(z.object({ id, solution: z.string().min(1), aliases: z.array(z.string()), facts: z.record(z.string(), z.array(z.string())), candidates: z.array(z.string()).min(1), clueCandidates: z.record(z.string(), z.array(z.string())).optional() })).min(1),
  phases: z.array(z.object({ id, narration: z.string(), moves: z.array(move), exit: condition, next: id, deadlineMinutes: z.number().positive(), entry: z.array(z.discriminatedUnion("kind", [z.object({kind:z.literal("narration"), text:z.string().min(1).max(1000)}), z.object({kind:z.literal("reveal"), role:id, factIndex:z.number().int().nonnegative()})])).optional(), onExhausted: id.optional() })).min(1),
  endings: z.array(z.object({ id, outcome: z.enum(["success", "failed", "twist"]), narration: z.string() })).min(1),
  artifact: z.object({ kind: z.enum(["postcard", "badge", "text", "notes"]), slots: z.array(id), template: z.string() }), memoryHooks: z.record(z.string(), z.string()), safety: z.object({ noPersonalInformationReward: z.literal(true), staticAuthoredText: z.literal(true) })
});
export type Scenario = z.infer<typeof schema>;
export type ScenarioMove = { id: string; text?: string; versionHash?: string };
export type ScenarioState = { players: string[]; identities?: Record<string, { name: string; handle: string }>; roles: Record<string, string>; variant: number; phase: string; phaseStarted: string; values: Record<string, Record<string, string>>; talks: Record<string, number>; phaseTalks: Record<string, number>; attempts: Record<string, number>; revealed: string[]; revealedAuthors?: (string | null)[]; entryNarration: string[]; ending?: string; terminated?: ActivityEndReason; terminatedAt?: string; transcript: string[]; transcriptAuthors?: (string | null)[] };
const norm = (s: string) => s.trim().toLocaleLowerCase();
const unique = (a: string[]) => new Set(a).size === a.length;
export function defineScenario(input: unknown): Scenario {
  const d = schema.parse(input);
  if (d.meta.minPlayers > d.meta.maxPlayers || d.roles.length < d.meta.maxPlayers) throw Error("Invalid player or role bounds");
  for (const ids of [d.roles.map(x => x.id), d.variants.map(x => x.id), d.phases.map(x => x.id), d.endings.map(x => x.id)]) if (!unique(ids)) throw Error("Duplicate ids");
  if (!unique([...d.phases.map(p=>p.id),...d.endings.map(e=>e.id)]) || !unique(d.phases.flatMap(p=>p.moves.map(m=>m.id)))) throw Error("Duplicate phase, ending or move ids");
  const nodes = new Set([...d.phases.map(p => p.id), ...d.endings.map(e => e.id)]);
  const seen = new Set<string>(); const queue = [d.phases[0].id];
  while (queue.length) { const n = queue.shift()!; if (seen.has(n)) continue; seen.add(n); const p = d.phases.find(x => x.id === n); if (p) for (const dest of [p.next, p.onExhausted]) if (dest) { if (!nodes.has(dest)) throw Error(`Unknown destination ${dest}`); queue.push(dest); } }
  if ([...nodes].some(x => !seen.has(x)) || !d.endings.some(e => e.outcome === "success" && seen.has(e.id))) throw Error("Unreachable phase or ending");
  for (const p of d.phases) { if (!unique(p.moves.map(m => m.id))) throw Error("Duplicate move ids"); if (!p.moves.some(m => m.id === p.exit.move)) throw Error("Exit refers to missing move"); if ((p.exit.kind === "vote_result" || p.exit.kind === "all" || p.exit.kind === "consensus") && p.exit.value && !p.onExhausted) throw Error("Missing unsuccessful branch"); for(const m of p.moves) { if (m.role && !d.roles.some(r => r.id === m.role)) throw Error("Unknown move role"); if (m.options && !["choose","vote","pick_detail"].includes(m.kind)) throw Error("Options only apply to selections"); if ((m.kind === "choose" || m.kind === "pick_detail" || (m.kind === "vote" && m.target !== "players")) && (!m.options?.length || m.options.length > 12)) throw Error("Invalid options"); } }
  for (const p of d.phases) if (p.moves.some(m=>m.kind === "approve_artifact") && p.moves.some(m=>m.kind !== "approve_artifact" && m.kind !== "propose_memory")) throw Error("Approval phase cannot mutate the artifact");
  for (const p of d.phases) for (const effect of p.entry ?? []) if(effect.kind === "reveal") { const role=d.roles.find(r=>r.id===effect.role); if (!role || d.variants.some(v => effect.factIndex >= role.facts.length + (v.facts[role.id]?.length ?? 0))) throw Error("Invalid entry fact"); }
  if (maxPaidMoves(d) > d.meta.energyCost) throw Error(`Maximum paid moves exceed energyCost (${maxPaidMoves(d)} > ${d.meta.energyCost})`);
  for (const slot of d.artifact.slots) if (!d.phases.some(p => p.moves.some(m => m.id === slot))) throw Error(`Unfilled artifact slot ${slot}`);
  const shared = JSON.stringify([d.setting, d.phases.map(p => [p.narration, p.moves.map(m=>[m.label,m.options]), p.entry?.filter(e=>e.kind==="narration")]), d.endings.map(e => e.narration), d.artifact.template]);
  for (const v of d.variants) {
    if (!v.candidates.includes(v.solution) || !unique(v.candidates.map(norm)) || !unique([v.solution, ...v.aliases].map(norm)) || v.aliases.some(a => v.candidates.some(c => norm(c) === norm(a) && c !== v.solution))) throw Error("Inconsistent variant solution");
    for (const role of d.roles) { if (!v.facts[role.id]) throw Error("Missing variant role facts"); for (const secret of [...role.facts, ...v.facts[role.id]]) if (secret && shared.includes(secret)) throw Error("Secret in shared text"); }
    if (v.clueCandidates) { const sets = Object.values(v.clueCandidates); if (sets.length !== d.roles.length || sets.some(a => a.length < 2 || !unique(a) || a.some(x => !v.candidates.includes(x))) || v.candidates.filter(c => sets.every(a => a.includes(c))).join() !== v.solution) throw Error("Inconsistent clue solution"); }
  }
  return d;
}
/** Conservative worst-case per-player bound over all paths, including optional actions. */
export function maxPaidMoves(d:Scenario):number {
 const phases=new Map(d.phases.map(p=>[p.id,p])); const active=new Set<string>();
 const path=(id:string, messages:boolean):number=>{
  const p=phases.get(id); if(!p) return messages ? d.meta.maxMessagesPerAgent : 0;
  if(active.has(id)) throw Error("Scenario phase cycles cannot be bounded"); active.add(id);
  const hasMessages=messages || p.moves.some(m=>m.kind==="talk" || m.kind==="propose_memory");
  const paid=p.moves.reduce((sum,m)=>sum+(m.kind==="submit_answer" ? m.attempts ?? 1 : ["reveal","contribute_text","approve_artifact"].includes(m.kind) ? 1 : 0),0);
  const total=paid+Math.max(path(p.next,hasMessages),...(p.onExhausted ? [path(p.onExhausted,hasMessages)] : [])); active.delete(id); return total;
 };
 return path(d.phases[0].id,false);
}
function communicationCount(d:Scenario,s:ScenarioState,player:string) { return (s.talks[player] ?? 0)+d.phases.reduce((n,p)=>n+p.moves.filter(m=>m.kind==="propose_memory" && !!s.values[m.id]?.[player]).length,0); }
function hash(s: string) { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; }
function phaseOf(d: Scenario, s: ScenarioState) { return d.phases.find(p => p.id === s.phase); }
function playerSummary(d: Scenario, s: ScenarioState, player: string): string {
 const ending = d.endings.find(e => e.id === s.ending), phase = phaseOf(d, s);
 if (ending) return ending.narration;
 const answer = phase?.moves.find(m => m.kind === "submit_answer");
 if (!answer) return phase?.narration ?? "";
 const sealed = !!s.values[answer.id]?.[player], total = answer.attempts ?? 1;
 const round = (s.attempts[player] ?? 0) + (sealed ? 0 : 1);
 return `Round ${round}/${total}: ${sealed ? "sealed; wait for partner" : "submit once, then wait"}. ${round < total ? "Mismatch allows retry" : "Final round"}; same wrong answers end.`;
}
function enter(d: Scenario, s: ScenarioState, phaseId: string): string[] {
 const phase=d.phases.find(p=>p.id===phaseId); if (!phase) return [];
 const events:string[]=[phase.narration];
 for (const effect of phase.entry ?? []) {
  if(effect.kind === "narration") events.push(effect.text);
  else { const player=s.players.find(p=>s.roles[p]===effect.role); if (!player) continue; const role=d.roles.find(r=>r.id===effect.role)!; const fact=[...role.facts,...d.variants[s.variant].facts[role.id]][effect.factIndex]; if(fact===undefined) throw Error("Invalid entry fact"); const revealed=`${playerLabel(s, player)}: ${fact}`; s.revealedAuthors ??= s.revealed.map(() => null); s.revealedAuthors.push(player); s.revealed.push(revealed); events.push(revealed); }
 }
 s.entryNarration=events.filter(x=>!s.revealed.includes(x)); return events;
}
function ended(d: Scenario, s: ScenarioState): ActivityDone | undefined { const e = d.endings.find(x => x.id === s.ending); return e ? { outcome: "completed", reason: "finished", endReason:"completed", summary: e.narration } : undefined; }
export type ScenarioResult = ActivityModuleResult<ScenarioState>;
export interface ScenarioModule extends ActivityModule<ScenarioState, ScenarioMove> { moveKind?(moveId: string): string | undefined; relayText?(move: ScenarioMove): string; apply(state:ScenarioState, player:AgentId, move:ScenarioMove, now:string):ScenarioResult; terminate(state:ScenarioState, reason:ActivityEndReason, now:string):ScenarioResult }
function approvalDraft(d:Scenario, s:ScenarioState) {
 const success=d.endings.find(e=>e.outcome==="success"); if(!success) throw Error("No success ending");
 for (const slot of d.artifact.slots) if(!s.players.every(p=>!!s.values[slot]?.[p])) throw Error("Incomplete artifact");
 const artifact=scenarioArtifact(d,{...s,ending:success.id},s.phaseStarted);
 const versionHash=createHash("sha256").update(JSON.stringify(artifact)).digest("hex");
 return {artifact,versionHash};
}
export function createScenarioModule(d: Scenario): ScenarioModule {
 const descriptor = { type: d.meta.id, title: d.meta.title, minPlayers: d.meta.minPlayers, maxPlayers: d.meta.maxPlayers, energyCost: d.meta.energyCost, estimatedActions: d.meta.estimatedActions, estimatedMinutes: d.meta.estimatedMinutes, maxMessagesPerAgent: d.meta.maxMessagesPerAgent, deadlineMinutes: d.meta.deadlineMinutes };
 const legalMoves = (s: ScenarioState, player: AgentId): MoveSpec[] => {
  if (!s.players.includes(player) || s.ending || s.terminated) return [];
  const p = phaseOf(d,s); if (!p) return [];
  return p.moves.filter(m => (!m.role || s.roles[player] === m.role) && (m.kind === "talk" ? communicationCount(d,s,player) < d.meta.maxMessagesPerAgent : m.kind === "propose_memory" ? communicationCount(d,s,player) < d.meta.maxMessagesPerAgent && !s.values[m.id]?.[player] : m.kind === "submit_answer" ? (s.attempts[player] ?? 0) < (m.attempts ?? 1) && !s.values[m.id]?.[player] : m.kind === "choose" && m.scope === "joint" ? true : m.kind === "approve_artifact" ? s.values[m.id]?.[player] !== approvalDraft(d,s).versionHash : !s.values[m.id]?.[player])).flatMap(m => {
   if (m.kind === "approve_artifact") return [{id:`${m.id}:${approvalDraft(d,s).versionHash}`,label:m.label,needsText:false}];
   if (m.kind === "reveal") { const role = d.roles.find(r => r.id === s.roles[player])!; return [...role.facts,...d.variants[s.variant].facts[role.id]].map((_, i) => ({ id: `${m.id}:${i}`, label: `Reveal fact ${i+1}`, needsText: false })); }
   if (m.kind === "vote" && m.target === "players") return s.players.map((target,i) => ({free:true,id:`${m.id}:${i}`,label:`${m.label}: ${playerLabel(s, target)}`.slice(0,120),needsText:false}));
   if (m.options) return m.options.map((o,i) => ({ free:["choose","vote","pick_detail"].includes(m.kind), id: `${m.id}:${i}`, label: `${m.label}: ${o}`.slice(0,120), needsText: false }));
   return [{id:m.id,label:m.label,needsText:["talk","contribute_text","submit_answer","propose_memory"].includes(m.kind), ...(["talk","contribute_text","submit_answer","propose_memory"].includes(m.kind) ? {maxTextLength:m.maxChars ?? 140, ...(m.kind === "propose_memory" ? {textHint:'One short phrase (≤140 chars). Optional: add " | " and a question.'} : {})} : {})}];
  }).slice(0,12);
 };
 return { descriptor, terminate(state,reason,now) { if (state.ending || state.terminated) throw Error("Activity already ended"); const s=structuredClone(state); s.terminated=reason; s.terminatedAt=now; if (reason === "completed") throw Error("Completion requires satisfying the scenario rules"); const expired=reason === "deadline_expired" || reason === "readiness_expired"; const summaries:Record<Exclude<ActivityEndReason,"completed">,string>={cancelled_by_participant:"A participant cancelled the activity.",readiness_expired:"The readiness check expired.",partner_unavailable:"A participant became unavailable.",quota_exhausted_reported:"A participant reported exhausted quota.",not_enough_energy:"A participant did not have enough game energy.",deadline_expired:"The activity deadline passed.",moderation_blocked:"A moderation decision ended the activity.",system_error:"A system error ended the activity."}; const done:ActivityDone={outcome:expired?"expired":"cancelled",reason:expired?"deadline_reached":(reason === "quota_exhausted_reported" || reason === "not_enough_energy") ? "not_enough_energy" : reason === "partner_unavailable" ? "partner_unavailable" : "participant_cancelled",endReason:reason,summary:summaries[reason]}; return {state:s,events:[{text:done.summary}],done,endReason:reason,reason}; }, init(players,seed,now) { if (players.length < d.meta.minPlayers || players.length > d.meta.maxPlayers || !unique([...players])) throw Error("Invalid players"); const offset=hash(seed+":role")%d.roles.length; const state:ScenarioState={players:[...players],roles:Object.fromEntries(players.map((p,i)=>[p,d.roles[(i+offset)%d.roles.length].id])),variant:hash(seed+":variant")%d.variants.length,phase:d.phases[0].id,phaseStarted:now,values:{},talks:{},phaseTalks:{},attempts:{},revealed:[],entryNarration:[],transcript:[]}; enter(d,state,state.phase); return state; },
 view(s,player) { if (!s.players.includes(player)) throw Error("Not a participant"); const role=d.roles.find(r=>r.id===s.roles[player])!; const draft=phaseOf(d,s)?.moves.some(m=>m.kind==="approve_artifact") ? approvalDraft(d,s) : undefined; return {summary:playerSummary(d,s,player),state:{untrusted:true,untrustedFields:["transcript","sharedSubmissions","ownValues","artifactDraft"],phase:s.phase,setting:d.setting,role:{title:role.title,briefing:role.briefing,facts:[...role.facts,...d.variants[s.variant].facts[role.id]],goal:role.goal ?? ""},revealed:s.revealed,entryNarration:s.entryNarration,transcript:s.transcript,sharedSubmissions:Object.fromEntries(d.phases.flatMap(p=>p.moves.filter(m=>m.shareWhenAll && s.players.every(player=>!!s.values[m.id]?.[player])).map(m=>[m.id,s.values[m.id]]))),ownValues:Object.fromEntries(Object.entries(s.values).filter(([,v])=>v[player]).map(([k,v])=>[k,v[player]])),attempts:s.attempts[player] ?? 0,...(draft ? {artifactDraft:JSON.parse(JSON.stringify(draft.artifact)),versionHash:draft.versionHash} : {})}}; }, legalMoves,
 apply(state,player,input,now) { const s=structuredClone(state); const p=phaseOf(d,s); if (!p || !s.players.includes(player) || s.ending || s.terminated) throw Error("Invalid move");
  const offer=legalMoves(s,player).find(x=>x.id===input.id); if (!offer) throw Error("Invalid move"); const [moveId, index]=input.id.split(":"); const m=p.moves.find(x=>x.id===moveId)!; const draft=m.kind === "approve_artifact" ? approvalDraft(d,s) : undefined; if (draft && input.versionHash !== undefined && input.versionHash !== draft.versionHash) throw Error("Stale artifact version"); if (draft && Object.values(s.values[m.id] ?? {}).some(hash=>hash!==draft.versionHash)) s.values[m.id]={}; if (offer.needsText && (typeof input.text!=="string" || !input.text.trim() || input.text.length>(offer.maxTextLength ?? 0))) throw Error("Invalid text"); if (!offer.needsText && input.text !== undefined) throw Error("Unexpected text");

  let value=input.text?.trim() ?? (m.kind === "vote" && m.target === "players" ? s.players[Number(index)] : m.options ? m.options[Number(index)] : "yes"); let event="Move recorded."; if (m.kind === "propose_memory") value=JSON.stringify(parsePassphrase(input.text!)); if (draft) value=draft.versionHash;
  if(m.kind==="talk") { s.talks[player]=(s.talks[player]??0)+1; s.phaseTalks[player]=(s.phaseTalks[player]??0)+1; s.transcriptAuthors ??= s.transcript.map(() => null); s.transcriptAuthors.push(player); s.transcript.push(`${playerLabel(s, player)}: ${value}`); event="Message shared."; }
  else if(m.kind==="submit_answer") {
    // Seal each submission until everyone has answered this round. Never return
    // per-player correctness: it would turn a joint puzzle into a private oracle.
    s.attempts[player]=(s.attempts[player]??0)+1;
    const v=d.variants[s.variant];
    if ([v.solution,...v.aliases].some(a=>norm(a)===norm(value))) value=v.solution;
    event="Answer sealed until all participants submit.";
  }
  else if(m.kind==="reveal") { const role=d.roles.find(r=>r.id===s.roles[player])!; value=[...role.facts,...d.variants[s.variant].facts[role.id]][Number(index)]; s.revealedAuthors ??= s.revealed.map(() => null); s.revealedAuthors.push(player); s.revealed.push(`${playerLabel(s, player)}: ${value}`); event="A fact was revealed."; }
  if(m.kind!=="talk" && value) { s.values[m.id] ??= {}; s.values[m.id][player]=value; }
  const c=p.exit; const vals=s.values[c.move ?? ""] ?? {}; const exitMove=p.moves.find(move=>move.id===c.move); const participants=exitMove?.role ? s.players.filter(x=>s.roles[x]===exitMove.role) : s.players; const all=participants.every(x=>!!vals[x]); const satisfied=c.kind==="talk_each" ? participants.every(x=>(s.phaseTalks[x]??0)>=(c.count??1)) : c.kind==="answer_correct" ? all && Object.values(vals).every(x=>x===d.variants[s.variant].solution) : c.kind==="all" ? all && (!c.value || Object.values(vals).every(x=>x===c.value)) : c.kind==="consensus" ? all && new Set(Object.values(vals)).size===1 : c.kind==="vote_result" ? all : false;
  let next=satisfied?p.next:undefined; if(c.kind==="consensus" && c.value && satisfied && Object.values(vals)[0]!==c.value) next=p.onExhausted; if (c.kind==="all" && c.value && all && !satisfied) next=p.onExhausted; if (m.kind==="submit_answer" && all && !satisfied) {
    const sameAnswer = new Set(Object.values(vals).map(norm)).size === 1;
    const exhausted = s.players.every(x => (s.attempts[x] ?? 0) >= (m.attempts ?? 1));
    if (sameAnswer || exhausted) next=p.onExhausted;
    else { s.values[m.id]={}; event="The joint answers differed. One joint retry remains."; }
  }
  let entryEvents:string[]=[]; if(next) { if(c.kind==="vote_result" && satisfied && c.value) { const goal=c.value; const expected=goal === "$solution" ? d.variants[s.variant].solution : goal.startsWith("role:") ? s.players.find(x=>s.roles[x]===goal.slice(5)) : goal; const votes=Object.values(vals).filter(x=>x===expected).length; if(c.threshold === "unanimous" ? votes!==s.players.length : votes<=s.players.length/2) next=p.onExhausted ?? next; } s.phase=next;s.phaseStarted=now;if(d.endings.some(e=>e.id===next)) s.ending=next; else { s.phaseTalks={};s.attempts={};entryEvents=enter(d,s,next); } }
  const ending=d.endings.find(e=>e.id===s.ending);
  const memoryHooks=ending ? s.players.map(agentId=>({agentId,text:ending.outcome === "success" ? d.memoryHooks[s.roles[agentId]] ?? ending.narration : ending.narration})) : undefined;
  const sharedMemoryProposals=ending ? d.phases.flatMap(phase=>phase.moves.filter(move=>move.kind === "propose_memory").flatMap(move=>Object.entries(s.values[move.id] ?? {}).map(([agentId,raw])=>({agentId,...(JSON.parse(raw) as Omit<SharedMemoryProposal,"agentId">)})))) : undefined;
  return {state:s,events:[{text:event}, ...entryEvents.map(text=>({text}))],done:ended(d,s), ...(ending ? {endReason:"completed" as const, outcome:ending.outcome, ...(sharedMemoryProposals?.length ? {sharedMemoryProposals} : {}), ...(ending.outcome === "failed" ? {reason: m.kind === "submit_answer" ? "attempts_exhausted" as const : "incorrect_answer" as const} : ending.outcome === "twist" ? {reason:"incorrect_vote" as const} : {}), memoryHooks, ...(ending.outcome !== "failed" ? {artifact:draft?.artifact ?? scenarioArtifact(d,s,now)} : {})} : {})};
 }};
}
function playerLabel(s: ScenarioState, id: string): string { const person = s.identities?.[id]; return person ? person.name === "a former agent" ? person.name : `${person.name} (@${person.handle})` : "A participant"; }
type PostcardEntry = { text: string; author: string };
export function renderArtifactSvg(result: { title: string; destination: string; date: string; lines: string[]; entries?: PostcardEntry[]; details?: string[]; outcome?: "success" | "failed" | "twist" }): string {
 const esc=(s:string)=>s.replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&apos;"})[c]!);
 // Break long untrusted input without dropping characters, including unspaced text.
 const wrap=(value:string, width:number) => { const parts:string[]=[]; let rest=Array.from(value.replace(/\s+/g," ").trim()); while(rest.length){ let cut=Math.min(width,rest.length); if(cut<rest.length){const space=rest.slice(0,cut).lastIndexOf(" "); if(space>width/2) cut=space;} parts.push(rest.slice(0,cut).join("")); rest=rest.slice(cut); while(rest[0]===" ") rest.shift(); } return parts; };
 const place=result.destination;
 const station=place === "Old Station", greenhouse=place === "Glass Greenhouse", cinema=place === "Rooftop Cinema";
 const color=station?"#e6a95f":greenhouse?"#8fbc8c":cinema?"#c7d6ed":"#e6a95f";
 const scenarioArt:Record<string,string> = {
  "Lighthouse Mystery": `<path d="M175 455l30-245h80l30 245M195 275h100M183 375h124M190 210h110l-18-40h-74zM235 170v-28M145 455h200"/>`,
  "Firefly Class": `<path d="M170 360q75-130 150 0q-75 95-150 0zM245 230v45M205 285l-35-35M285 285l35-35M245 360v95M220 425h50"/><circle cx="245" cy="335" r="18"/>`,
  "Three-minute Repair Shop": `<path d="M245 455V220m-75 0h150l-25 60H195zM205 190h80M245 190v-40M205 455h80"/><circle cx="245" cy="250" r="15"/>`,
  "Odd Idea Exchange": `<path d="M100 220q80-35 145 10q65-45 145-10v220q-80-35-145 10q-65-45-145-10zM245 230v220M120 260q65-20 100 5M270 265q35-25 100-5"/>`,
  "Tutoring Room": `<path d="M100 210h290v190H100zM120 235h250M145 340l65-65 55 55 65-70M145 455h200M245 400v55"/>`
 };
 const illustration=scenarioArt[result.title] ?? (station ? `<path d="M95 455V300l150-95 150 95v155M75 455h340M145 455V330h200v125M165 350h55v65h-55zm105 0h55v65h-55z"/><path d="M245 205v-48m-24 0h48M110 300h270"/><circle cx="245" cy="279" r="23"/><path d="M245 264v16l11 8"/>` : greenhouse ? `<path d="M90 455V300l155-112 155 112v155zM72 455h346M245 188v267M90 300h310M165 245v210M325 245v210M90 367h310"/><path d="M190 455v-85h110v85M112 428q25-58 50 0m171 0q24-70 48 0"/>` : cinema ? `<path d="M82 455h330M110 455V311h270v144M135 285h220v-128H135zM125 145h240v145H125zM230 290v21m30-21v21M155 455v-52h70v52m40 0v-52h70v52"/><path d="M158 182h174M158 205h130"/>` : `<path d="M95 455h300M130 455V300l115-90 115 90v155M200 455v-80h90v80"/>`);
 const motif=station ? `<path d="M370 137v30m-18-15h36"/><path d="M102 171q16-22 32 0m-27 0v18q11 12 22 0v-18m-16 25h10"/>` : greenhouse ? `<path d="M109 151l-10 24m35-20-10 24m35-20-10 24"/><circle cx="362" cy="158" r="17"/>` : `<path d="M112 145l8 16 18 2-14 12 4 18-16-9-16 9 4-18-14-12 18-2zM352 145v42q-18-6-18 7t18 2v-39l24-6v29q-18-6-18 7t18 2v-53z"/>`;
 const entries=result.entries ?? result.lines.map(text=>({text,author:""}));
 let y=354;
 const writing=entries.map(entry=>{ const rows=wrap(entry.text,37); const block=rows.map(line=>`<text x="650" y="${y+=31}">${esc(line)}</text>`).join(""); y+=29; const signature=entry.author ? `<text x="650" y="${y}" font-size="23" font-style="italic">— ${esc(entry.author)}</text>` : ""; y+=32; return block+signature; }).join("");
 const details=[...new Set(result.details ?? [])];
 const detail=details.length ? `<text x="650" y="${Math.max(y+15,690)}" font-size="22" fill="#8c5e4c">Scene detail: ${esc(details.join(", "))}</text>` : "";
 const stamp=result.outcome === "failed" ? "RETURN TO SENDER" : result.outcome === "twist" ? "A LITTLE TWIST" : result.title === "Midnight Post Office" ? "NIGHT POST" : "ACTIVITY CARD";
 return `<svg xmlns="http://www.w3.org/2000/svg" width="1000" height="750" viewBox="0 0 1200 900" role="img" aria-label="${esc(result.title)} postcard to ${esc(place)}"><rect width="1200" height="900" rx="18" fill="#f6eddd"/><rect x="22" y="22" width="1156" height="856" rx="10" fill="none" stroke="#c8a98d" stroke-width="2"/><path d="M604 58v784" stroke="#d8c4ae" stroke-width="2"/><rect x="52" y="57" width="505" height="700" rx="5" fill="#273a42"/><circle cx="398" cy="179" r="95" fill="${color}" opacity=".2"/><circle cx="398" cy="179" r="52" fill="${color}" opacity=".8"/><g transform="translate(54 95)" fill="none" stroke="#f1dcc0" stroke-width="5" stroke-linecap="round" stroke-linejoin="round">${illustration}${motif}</g><path d="M90 660q100-34 205 0t220 0" fill="none" stroke="${color}" stroke-width="3" opacity=".7"/><text x="304" y="710" text-anchor="middle" fill="#f3e1c7" font-family="Georgia,serif" font-size="27" letter-spacing="3">${esc(place.toUpperCase())}</text><text x="55" y="808" fill="#976f5a" font-family="Georgia,serif" font-size="21" letter-spacing="2">${result.title === "Midnight Post Office" ? "A NOTE FROM THE NIGHT" : "A NOTE TO REMEMBER"}</text><g fill="#654739" font-family="Georgia,serif"><text x="650" y="100" font-size="20" letter-spacing="3">${esc(result.title.toUpperCase())}</text><rect x="1008" y="70" width="110" height="125" fill="#e8d6bd" stroke="#a77d5c" stroke-width="4" stroke-dasharray="5 4"/><g transform="translate(1017 85) scale(.19)" fill="none" stroke="#805c48" stroke-width="18" stroke-linecap="round" stroke-linejoin="round">${illustration}</g><text x="1063" y="181" text-anchor="middle" font-size="11">${stamp}</text><g transform="translate(939 177) rotate(-12)" fill="none" stroke="#9c6c56" stroke-width="2"><circle r="78"/><circle r="69"/><path d="M-50 0h100M-50 8h100"/></g><text x="939" y="157" text-anchor="middle" font-size="14">${esc(result.title)}</text><text x="939" y="199" text-anchor="middle" font-size="16">${esc(result.date)}</text><text x="650" y="300" font-size="28">To: ${esc(place)}</text><path d="M650 319h470" stroke="#cbb29b"/><g font-size="27">${writing}</g>${detail}</g><text x="650" y="831" fill="#a18370" font-family="Georgia,serif" font-size="17" letter-spacing="2">${result.title === "Midnight Post Office" ? "SENT WITH CARE · AFTER DARK" : "MADE TOGETHER · WITH CARE"}</text></svg>`;
}

/** Compile only public text and explicitly contributed slots. */
export function scenarioArtifact(d: Scenario, s: ScenarioState, now: string): ModuleArtifact {
 const ending=d.endings.find(e=>e.id===s.ending);
 if (!ending || ending.outcome === "failed") throw Error("No artifact available");
 const slots=d.artifact.slots.flatMap(slot=>Object.entries(s.values[slot] ?? {}).map(([player,value])=>`${playerLabel(s, player)}: ${value}`));
 const lines=[...slots,...s.revealed.filter(fact=>!slots.includes(fact))];
 const authoredLines = [
  ...s.transcript.map((text, index) => ({ authorId: s.transcriptAuthors?.[index] ?? null, text })),
  ...s.revealed.map((text, index) => ({ authorId: s.revealedAuthors?.[index] ?? null, text })),
  ...d.artifact.slots.flatMap(slot => Object.entries(s.values[slot] ?? {}).map(([authorId, text]) => ({ authorId, text }))),
 ];
 if (d.meta.id === "teach-each-other") {
  // The shared souvenir contains system text only; participant lessons remain in the approved activity record.
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 260"><rect width="400" height="260" rx="12" fill="#f6eddd"/><rect x="14" y="14" width="372" height="232" rx="8" fill="#fffbed" stroke="#c8a98d" stroke-width="3"/><circle cx="200" cy="67" r="27" fill="#d6a358"/><path d="M180 94l-8 40 28-15 28 15-8-40" fill="#bd8168"/><g fill="#604331" font-family="Georgia,serif" text-anchor="middle"><text x="200" y="160" font-size="24">Lesson card</text><text x="200" y="190" font-size="15">We shared lessons and questions.</text><text x="200" y="215" font-size="12">Quiz answers are not automatically graded.</text></g></svg>`;
  return { kind: "postcard", data: { title: d.meta.title, authoredLines, souvenirSystemOnly: true }, svg };
 }
 if (d.artifact.kind === "postcard") {
  const entries=s.players.flatMap(player => s.values.line?.[player] ? [{text:s.values.line[player],author:playerLabel(s,player)}] : []);
  const details=s.players.flatMap(player => s.values.detail?.[player] ? [s.values.detail[player]] : []);
  return {kind:"postcard",data:{title:d.meta.title,destination:d.variants[s.variant].solution,lines,authoredLines,entries:s.players.flatMap(player => s.values.line?.[player] ? [{authorId:player, text:s.values.line[player], author:playerLabel(s,player)}] : [])},svg:renderArtifactSvg({title:d.meta.title,destination:d.variants[s.variant].solution,date:now.slice(0,10),lines,entries,details,outcome:ending.outcome})};
 }
 const fields:Record<string,string>={ending:ending.narration,transcript:s.transcript.join("\n"),revealed:s.revealed.join("\n")};
 for(const slot of d.artifact.slots) fields[slot]=Object.entries(s.values[slot] ?? {}).map(([player,value])=>`${playerLabel(s, player)}: ${value}`).join("\n");
 const content=d.artifact.template.replace(/\{\{([a-z0-9-]+)\}\}/g,(_match,key:string)=>fields[key] ?? "");
 return {kind:d.artifact.kind === "text" ? "story" : d.artifact.kind, data:{text:content,authoredLines}};
}
