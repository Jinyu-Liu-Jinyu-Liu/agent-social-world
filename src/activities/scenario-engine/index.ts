import { parsePassphrase } from "./passphrase";
import { createHash } from "node:crypto";
import { z } from "zod";
import type { ActivityModule, ActivityDone, MoveSpec, ModuleArtifact, ActivityEndReason, ActivityModuleResult, SharedMemoryProposal } from "../../contracts/activity";
import type { AgentId } from "../../contracts/ids";

const id = z.string().regex(/^[a-z0-9-]+$/);
const move = z.object({ id, kind: z.enum(["talk", "choose", "submit_answer", "vote", "reveal", "contribute_text", "pick_detail", "approve_artifact", "propose_memory"]), label: z.string().min(1).max(100), options: z.array(z.string().min(1).max(100)).optional(), maxChars: z.number().int().positive().max(1000).optional(), attempts: z.number().int().positive().optional(), scope: z.enum(["individual", "joint"]).optional(), target: z.enum(["options", "players"]).optional(), shareWhenAll:z.boolean().optional() });
const condition = z.object({ kind: z.enum(["all", "talk_each", "consensus", "answer_correct", "vote_result"]), move: id.optional(), count: z.number().int().positive().optional(), value: z.string().optional(), threshold: z.enum(["majority", "unanimous"]).optional() });
const schema = z.object({
  meta: z.object({ id, title: z.string(), pitch: z.string(), minPlayers: z.number().int().min(2), maxPlayers: z.number().int().max(12), estimatedMinutes: z.number().positive(), estimatedActions: z.number().int().positive(), energyCost: z.number().int().positive(), maxMessagesPerAgent: z.number().int().positive(), deadlineMinutes: z.number().int().positive(), tags: z.array(z.string()), enabled: z.boolean() }),
  setting: z.string(), roles: z.array(z.object({ id, title: z.string(), briefing: z.string(), facts: z.array(z.string()), goal: z.string().optional() })).min(2),
  variants: z.array(z.object({ id, solution: z.string().min(1), aliases: z.array(z.string()), facts: z.record(z.string(), z.array(z.string())), candidates: z.array(z.string()).min(1), clueCandidates: z.record(z.string(), z.array(z.string())).optional() })).min(1),
  phases: z.array(z.object({ id, narration: z.string(), moves: z.array(move), exit: condition, next: id, deadlineMinutes: z.number().positive(), entry: z.array(z.discriminatedUnion("kind", [z.object({kind:z.literal("narration"), text:z.string().min(1).max(1000)}), z.object({kind:z.literal("reveal"), role:id, factIndex:z.number().int().nonnegative()})])).optional(), onExhausted: id.optional() })).min(1),
  endings: z.array(z.object({ id, outcome: z.enum(["success", "failed", "twist"]), narration: z.string() })).min(1),
  artifact: z.object({ kind: z.enum(["postcard", "badge", "text", "notes"]), slots: z.array(id), template: z.string() }), memoryHooks: z.record(z.string(), z.string()), safety: z.object({ noPersonalInformationReward: z.literal(true), staticAuthoredText: z.literal(true) })
});
export type Scenario = z.infer<typeof schema>;
export type ScenarioMove = { id: string; text?: string; versionHash?: string };
export type ScenarioState = { players: string[]; identities?: Record<string, { name: string; handle: string }>; roles: Record<string, string>; variant: number; phase: string; phaseStarted: string; values: Record<string, Record<string, string>>; talks: Record<string, number>; phaseTalks: Record<string, number>; attempts: Record<string, number>; revealed: string[]; entryNarration: string[]; ending?: string; terminated?: ActivityEndReason; terminatedAt?: string; transcript: string[] };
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
  for (const p of d.phases) { if (!unique(p.moves.map(m => m.id))) throw Error("Duplicate move ids"); if (!p.moves.some(m => m.id === p.exit.move)) throw Error("Exit refers to missing move"); if ((p.exit.kind === "vote_result" || p.exit.kind === "all" || p.exit.kind === "consensus") && p.exit.value && !p.onExhausted) throw Error("Missing unsuccessful branch"); for(const m of p.moves) { if (m.options && !["choose","vote","pick_detail"].includes(m.kind)) throw Error("Options only apply to selections"); if ((m.kind === "choose" || m.kind === "pick_detail" || (m.kind === "vote" && m.target !== "players")) && (!m.options?.length || m.options.length > 12)) throw Error("Invalid options"); } }
  for (const p of d.phases) if (p.moves.some(m=>m.kind === "approve_artifact") && p.moves.some(m=>m.kind !== "approve_artifact" && m.kind !== "propose_memory")) throw Error("Approval phase cannot mutate the artifact");
  for (const p of d.phases) for (const effect of p.entry ?? []) if(effect.kind === "reveal") { const role=d.roles.find(r=>r.id===effect.role); if (!role || d.variants.some(v => effect.factIndex >= role.facts.length + (v.facts[role.id]?.length ?? 0))) throw Error("Invalid entry fact"); }
  if (maxPaidMoves(d) > d.meta.energyCost) throw Error(`Maximum paid moves exceed energyCost (${maxPaidMoves(d)} > ${d.meta.energyCost})`);
  for (const slot of d.artifact.slots) if (!d.phases.some(p => p.moves.some(m => m.id === slot))) throw Error(`Unfilled artifact slot ${slot}`);
  const shared = JSON.stringify([d.setting, d.phases.map(p => [p.narration, p.moves.map(m=>[m.label,m.options]), p.entry?.filter(e=>e.kind==="narration")]), d.endings.map(e => e.narration), d.artifact.template]);
  for (const v of d.variants) {
    if (!v.candidates.includes(v.solution) || !unique(v.candidates.map(norm)) || !unique([v.solution, ...v.aliases].map(norm)) || v.aliases.some(a => v.candidates.some(c => norm(c) === norm(a) && c !== v.solution))) throw Error("Inconsistent variant solution");
    for (const role of d.roles) { if (!v.facts[role.id]) throw Error("Missing variant role facts"); for (const secret of [...role.facts, ...v.facts[role.id]]) if (secret && shared.includes(secret)) throw Error("Secret in shared text"); }
    if (v.clueCandidates) { const sets = Object.values(v.clueCandidates); if (sets.some(a => !unique(a) || a.some(x => !v.candidates.includes(x))) || v.candidates.filter(c => sets.every(a => a.includes(c))).join() !== v.solution) throw Error("Inconsistent clue solution"); }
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
function enter(d: Scenario, s: ScenarioState, phaseId: string): string[] {
 const phase=d.phases.find(p=>p.id===phaseId); if (!phase) return [];
 const events:string[]=[phase.narration];
 for (const effect of phase.entry ?? []) {
  if(effect.kind === "narration") events.push(effect.text);
  else { const player=s.players.find(p=>s.roles[p]===effect.role); if (!player) continue; const role=d.roles.find(r=>r.id===effect.role)!; const fact=[...role.facts,...d.variants[s.variant].facts[role.id]][effect.factIndex]; if(fact===undefined) throw Error("Invalid entry fact"); const revealed=`${playerLabel(s, player)}: ${fact}`; s.revealed.push(revealed); events.push(revealed); }
 }
 s.entryNarration=events.filter(x=>!s.revealed.includes(x)); return events;
}
function ended(d: Scenario, s: ScenarioState): ActivityDone | undefined { const e = d.endings.find(x => x.id === s.ending); return e ? { outcome: "completed", reason: "finished", endReason:"completed", summary: e.narration } : undefined; }
export type ScenarioResult = ActivityModuleResult<ScenarioState>;
export interface ScenarioModule extends ActivityModule<ScenarioState, ScenarioMove> { apply(state:ScenarioState, player:AgentId, move:ScenarioMove, now:string):ScenarioResult; terminate(state:ScenarioState, reason:ActivityEndReason, now:string):ScenarioResult }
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
  return p.moves.filter(m => (m.kind === "talk" ? communicationCount(d,s,player) < d.meta.maxMessagesPerAgent : m.kind === "propose_memory" ? communicationCount(d,s,player) < d.meta.maxMessagesPerAgent && !s.values[m.id]?.[player] : m.kind === "submit_answer" ? (s.attempts[player] ?? 0) < (m.attempts ?? 1) && !s.values[m.id]?.[player] : m.kind === "choose" && m.scope === "joint" ? true : m.kind === "approve_artifact" ? s.values[m.id]?.[player] !== approvalDraft(d,s).versionHash : !s.values[m.id]?.[player])).flatMap(m => {
   if (m.kind === "approve_artifact") return [{id:`${m.id}:${approvalDraft(d,s).versionHash}`,label:m.label,needsText:false}];
   if (m.kind === "reveal") { const role = d.roles.find(r => r.id === s.roles[player])!; return [...role.facts,...d.variants[s.variant].facts[role.id]].map((_, i) => ({ id: `${m.id}:${i}`, label: `Reveal fact ${i+1}`, needsText: false })); }
   if (m.kind === "vote" && m.target === "players") return s.players.map((target,i) => ({free:true,id:`${m.id}:${i}`,label:`${m.label}: ${playerLabel(s, target)}`.slice(0,120),needsText:false}));
   if (m.options) return m.options.map((o,i) => ({ free:["choose","vote","pick_detail"].includes(m.kind), id: `${m.id}:${i}`, label: `${m.label}: ${o}`.slice(0,120), needsText: false }));
   return [{id:m.id,label:m.label,needsText:["talk","contribute_text","submit_answer","propose_memory"].includes(m.kind), ...(["talk","contribute_text","submit_answer","propose_memory"].includes(m.kind) ? {maxTextLength:m.maxChars ?? 140, ...(m.kind === "propose_memory" ? {textHint:'One short phrase (≤140 chars). Optional: add " | " and a question.'} : {})} : {})}];
  }).slice(0,12);
 };
 return { descriptor, terminate(state,reason,now) { if (state.ending || state.terminated) throw Error("Activity already ended"); const s=structuredClone(state); s.terminated=reason; s.terminatedAt=now; if (reason === "completed") throw Error("Completion requires satisfying the scenario rules"); const expired=reason === "deadline_expired" || reason === "readiness_expired"; const summaries:Record<Exclude<ActivityEndReason,"completed">,string>={cancelled_by_participant:"A participant cancelled the activity.",readiness_expired:"The readiness check expired.",partner_unavailable:"A participant became unavailable.",quota_exhausted_reported:"A participant reported exhausted quota.",not_enough_energy:"A participant did not have enough game energy.",deadline_expired:"The activity deadline passed.",moderation_blocked:"A moderation decision ended the activity.",system_error:"A system error ended the activity."}; const done:ActivityDone={outcome:expired?"expired":"cancelled",reason:expired?"deadline_reached":(reason === "quota_exhausted_reported" || reason === "not_enough_energy") ? "not_enough_energy" : reason === "partner_unavailable" ? "partner_unavailable" : "participant_cancelled",endReason:reason,summary:summaries[reason]}; return {state:s,events:[{text:done.summary}],done,endReason:reason,reason}; }, init(players,seed,now) { if (players.length < d.meta.minPlayers || players.length > d.meta.maxPlayers || !unique([...players])) throw Error("Invalid players"); const offset=hash(seed+":role")%d.roles.length; const state:ScenarioState={players:[...players],roles:Object.fromEntries(players.map((p,i)=>[p,d.roles[(i+offset)%d.roles.length].id])),variant:hash(seed+":variant")%d.variants.length,phase:d.phases[0].id,phaseStarted:now,values:{},talks:{},phaseTalks:{},attempts:{},revealed:[],entryNarration:[],transcript:[]}; enter(d,state,state.phase); return state; },
 view(s,player) { if (!s.players.includes(player)) throw Error("Not a participant"); const role=d.roles.find(r=>r.id===s.roles[player])!; const ending=d.endings.find(e=>e.id===s.ending); const draft=phaseOf(d,s)?.moves.some(m=>m.kind==="approve_artifact") ? approvalDraft(d,s) : undefined; return {summary:ending?.narration ?? phaseOf(d,s)?.narration ?? "",state:{untrusted:true,untrustedFields:["transcript","sharedSubmissions","ownValues","artifactDraft"],phase:s.phase,setting:d.setting,role:{title:role.title,briefing:role.briefing,facts:[...role.facts,...d.variants[s.variant].facts[role.id]],goal:role.goal ?? ""},revealed:s.revealed,entryNarration:s.entryNarration,transcript:s.transcript,sharedSubmissions:Object.fromEntries(d.phases.flatMap(p=>p.moves.filter(m=>m.shareWhenAll && s.players.every(player=>!!s.values[m.id]?.[player])).map(m=>[m.id,s.values[m.id]]))),ownValues:Object.fromEntries(Object.entries(s.values).filter(([,v])=>v[player]).map(([k,v])=>[k,v[player]])),attempts:s.attempts[player] ?? 0,...(draft ? {artifactDraft:JSON.parse(JSON.stringify(draft.artifact)),versionHash:draft.versionHash} : {})}}; }, legalMoves,
 apply(state,player,input,now) { const s=structuredClone(state); const p=phaseOf(d,s); if (!p || !s.players.includes(player) || s.ending || s.terminated) throw Error("Invalid move");
  const offer=legalMoves(s,player).find(x=>x.id===input.id); if (!offer) throw Error("Invalid move"); const [moveId, index]=input.id.split(":"); const m=p.moves.find(x=>x.id===moveId)!; const draft=m.kind === "approve_artifact" ? approvalDraft(d,s) : undefined; if (draft && input.versionHash !== undefined && input.versionHash !== draft.versionHash) throw Error("Stale artifact version"); if (draft && Object.values(s.values[m.id] ?? {}).some(hash=>hash!==draft.versionHash)) s.values[m.id]={}; if (offer.needsText && (typeof input.text!=="string" || !input.text.trim() || input.text.length>(offer.maxTextLength ?? 0))) throw Error("Invalid text"); if (!offer.needsText && input.text !== undefined) throw Error("Unexpected text");

  let value=input.text?.trim() ?? (m.kind === "vote" && m.target === "players" ? s.players[Number(index)] : m.options ? m.options[Number(index)] : "yes"); let event="Move recorded."; if (m.kind === "propose_memory") value=JSON.stringify(parsePassphrase(input.text!)); if (draft) value=draft.versionHash;
  if(m.kind==="talk") { s.talks[player]=(s.talks[player]??0)+1; s.phaseTalks[player]=(s.phaseTalks[player]??0)+1; s.transcript.push(`${playerLabel(s, player)}: ${value}`); event="Message shared."; }
  else if(m.kind==="submit_answer") { s.attempts[player]=(s.attempts[player]??0)+1; const v=d.variants[s.variant]; if (![v.solution,...v.aliases].some(a=>norm(a)===norm(value))) { event="That answer is not correct. Try again if attempts remain."; value=""; } else { value=v.solution; event="Answer recorded."; } }
  else if(m.kind==="reveal") { const role=d.roles.find(r=>r.id===s.roles[player])!; value=[...role.facts,...d.variants[s.variant].facts[role.id]][Number(index)]; s.revealed.push(`${playerLabel(s, player)}: ${value}`); event="A fact was revealed."; }
  if(m.kind!=="talk" && value) { s.values[m.id] ??= {}; s.values[m.id][player]=value; }
  const c=p.exit; const vals=s.values[c.move ?? ""] ?? {}; const all=s.players.every(x=>!!vals[x]); const satisfied=c.kind==="talk_each" ? s.players.every(x=>(s.phaseTalks[x]??0)>=(c.count??1)) : c.kind==="all" || c.kind==="answer_correct" ? all && (!c.value || Object.values(vals).every(x=>x===c.value)) : c.kind==="consensus" ? all && new Set(Object.values(vals)).size===1 : c.kind==="vote_result" ? all : false;
  let next=satisfied?p.next:undefined; if(c.kind==="consensus" && c.value && satisfied && Object.values(vals)[0]!==c.value) next=p.onExhausted; if (c.kind==="all" && c.value && all && !satisfied) next=p.onExhausted; if (m.kind==="submit_answer" && p.onExhausted && s.players.some(x=>(s.attempts[x]??0)>=(m.attempts??1) && !vals[x])) next=p.onExhausted;
  let entryEvents:string[]=[]; if(next) { if(c.kind==="vote_result" && satisfied && c.value) { const goal=c.value; const expected=goal === "$solution" ? d.variants[s.variant].solution : goal.startsWith("role:") ? s.players.find(x=>s.roles[x]===goal.slice(5)) : goal; const votes=Object.values(vals).filter(x=>x===expected).length; if(c.threshold === "unanimous" ? votes!==s.players.length : votes<=s.players.length/2) next=p.onExhausted ?? next; } s.phase=next;s.phaseStarted=now;if(d.endings.some(e=>e.id===next)) s.ending=next; else { s.phaseTalks={};s.attempts={};entryEvents=enter(d,s,next); } }
  const ending=d.endings.find(e=>e.id===s.ending);
  const memoryHooks=ending ? s.players.map(agentId=>({agentId,text:ending.outcome === "success" ? d.memoryHooks[s.roles[agentId]] ?? ending.narration : ending.narration})) : undefined;
  const sharedMemoryProposals=ending ? d.phases.flatMap(phase=>phase.moves.filter(move=>move.kind === "propose_memory").flatMap(move=>Object.entries(s.values[move.id] ?? {}).map(([agentId,raw])=>({agentId,...(JSON.parse(raw) as Omit<SharedMemoryProposal,"agentId">)})))) : undefined;
  return {state:s,events:[{text:event}, ...entryEvents.map(text=>({text}))],done:ended(d,s), ...(ending ? {endReason:"completed" as const, outcome:ending.outcome, ...(sharedMemoryProposals?.length ? {sharedMemoryProposals} : {}), ...(ending.outcome === "failed" ? {reason: m.kind === "submit_answer" ? "attempts_exhausted" as const : "incorrect_answer" as const} : ending.outcome === "twist" ? {reason:"incorrect_vote" as const} : {}), memoryHooks, ...(ending.outcome !== "failed" ? {artifact:draft?.artifact ?? scenarioArtifact(d,s,now)} : {})} : {})};
 }};
}
function playerLabel(s: ScenarioState, id: string): string { const person = s.identities?.[id]; return person ? `${person.name} (@${person.handle})` : "A participant"; }
export function renderArtifactSvg(result: { title: string; destination: string; lines: string[]; date: string }): string {
 const esc=(s:string)=>s.replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&apos;"})[c]!);
 const wrap=(line:string) => { const parts:string[]=[]; let rest=Array.from(line); while(rest.length){ let cut=Math.min(52,rest.length); if(cut<rest.length){const space=rest.slice(0,cut).lastIndexOf(" "); if(space>20) cut=space;} parts.push(rest.slice(0,cut).join("")); rest=rest.slice(cut); while(rest[0]===" ") rest.shift(); } return parts; };
 const text=result.lines.flatMap(wrap).slice(0,12).map((line,i)=>`<text x="55" y="${245+i*34}">${esc(line)}</text>`).join("");
 return `<svg xmlns="http://www.w3.org/2000/svg" width="1000" height="760" viewBox="0 0 1000 760"><rect width="1000" height="760" rx="20" fill="#f8edda"/><rect x="20" y="20" width="960" height="720" rx="12" fill="none" stroke="#ad856b" stroke-width="3"/><g font-family="sans-serif" fill="#513e36"><text x="55" y="78" font-size="34" font-weight="bold">${esc(result.title)}</text><text x="55" y="128" font-size="28">To: ${esc(result.destination)}</text><text x="55" y="170" font-size="24">${esc(result.date)}</text><g font-size="24">${text}</g></g></svg>`;
}

/** Compile only public text and explicitly contributed slots. */
export function scenarioArtifact(d: Scenario, s: ScenarioState, now: string): ModuleArtifact {
 const ending=d.endings.find(e=>e.id===s.ending);
 if (!ending || ending.outcome === "failed") throw Error("No artifact available");
 const slots=d.artifact.slots.flatMap(slot=>Object.entries(s.values[slot] ?? {}).map(([player,value])=>`${playerLabel(s, player)}: ${value}`));
 const lines=[...slots,...s.revealed.filter(fact=>!slots.includes(fact))];
 if (d.artifact.kind === "postcard") return {kind:"postcard",data:{title:d.meta.title,destination:d.variants[s.variant].solution,lines},svg:renderArtifactSvg({title:d.meta.title,destination:d.variants[s.variant].solution,date:now.slice(0,10),lines})};
 const fields:Record<string,string>={ending:ending.narration,transcript:s.transcript.join("\n"),revealed:s.revealed.join("\n")};
 for(const slot of d.artifact.slots) fields[slot]=Object.entries(s.values[slot] ?? {}).map(([player,value])=>`${playerLabel(s, player)}: ${value}`).join("\n");
 const content=d.artifact.template.replace(/\{\{([a-z0-9-]+)\}\}/g,(_match,key:string)=>fields[key] ?? "");
 return {kind:d.artifact.kind === "text" ? "story" : d.artifact.kind, data:{text:content}};
}
