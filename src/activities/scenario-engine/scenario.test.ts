import { ActivityDoneSchema, MemoryHookSchema, ModuleArtifactSchema, MoveSpecSchema, SharedMemoryProposalSchema } from "../../contracts/activity";
import { describe, expect, it } from "vitest";
import { createScenarioModule, defineScenario, maxPaidMoves, renderArtifactSvg } from ".";
import { simulate } from "./simulator";
import { scenarios } from "../modules";
import { midnightPost } from "../modules/scenarios/midnight-post";
const players=["agt_one","agt_two"], now="2026-11-07T00:00:00.000Z", mod=createScenarioModule(midnightPost);
describe("scenario engine",()=>{
 it("plays every postcard variant and is deterministic",()=>{ const found=new Set<number>(); for(let i=0;i<100;i++){const a=simulate(midnightPost,String(i)), b=simulate(midnightPost,String(i));expect(a).toEqual(b);expect(a.state.ending).toBe("success");found.add(a.state.variant);} expect(found.size).toBe(3); });
 it("hides other secrets and prevents early answers",()=>{ const s=mod.init(players,"1",now); for(const p of players){const other=players.find(x=>x!==p)!;const otherRole=midnightPost.roles.find(r=>r.id===s.roles[other])!;const view=JSON.stringify(mod.view(s,p));for(const secret of [...otherRole.facts,...midnightPost.variants[s.variant].facts[otherRole.id]]) expect(view).not.toContain(secret);expect(mod.legalMoves(s,p).some(m=>m.id==="answer")).toBe(false);} });
 it("does not reveal answer on wrong attempts and preserves partial failure",()=>{let s=mod.init(players,"1",now);for(const p of players)s=mod.apply(s,p,{id:"talk",text:"hello"},now).state;const solution=midnightPost.variants[s.variant].solution;let r=mod.apply(s,players[0],{id:"answer",text:"wrong"},now);expect(JSON.stringify(r.events)).not.toContain(solution);expect(()=>mod.apply(r.state,players[0],{id:"answer",text:"wrong"},now)).toThrow();r=mod.apply(r.state,players[1],{id:"answer",text:"wrong"},now);expect(r.state.ending).toBe("failed");expect(r.state.transcript).toHaveLength(2);});
 it("rejects unreachable, leaking and inconsistent definitions",()=>{const a=structuredClone(midnightPost);a.endings.push({id:"orphan",outcome:"success",narration:"Unused"});expect(()=>defineScenario(a)).toThrow();const b=structuredClone(midnightPost);b.setting+=b.variants[0].facts.keeper[0];expect(()=>defineScenario(b)).toThrow();const c=structuredClone(midnightPost);c.variants[0].solution="No such place";expect(()=>defineScenario(c)).toThrow();});
 it("simulates all stories",()=>{for(const s of scenarios) expect(simulate(s).state.ending).toBeTruthy();});
 it("escapes SVG text",()=>{const svg=renderArtifactSvg({title:"Card",destination:"Station",date:"2026-11-07",lines:["<script>alert(1)</script>"]});expect(svg).not.toContain("<script>");expect(svg).toContain("&lt;script&gt;");expect(Buffer.byteLength(svg)).toBeLessThan(30000);});
});

describe("scenario primitives and outcomes",()=>{
 it("applies phase entry narration and explicit reveal",()=>{const d=structuredClone(midnightPost);d.phases[0].entry=[{kind:"narration",text:"A bell rings."},{kind:"reveal",role:"keeper",factIndex:0}];const m=createScenarioModule(defineScenario(d));const s=m.init(players,"1",now);expect(s.entryNarration).toContain("A bell rings.");expect(s.revealed).toHaveLength(1);});
 it("lets players resolve a joint choice without changing private votes",()=>{const d=structuredClone(midnightPost);d.phases[0].moves=[{id:"choice",kind:"choose",label:"Choose",options:["A","B"],scope:"joint"}];d.phases[0].exit={kind:"consensus",move:"choice"};const m=createScenarioModule(defineScenario(d));let s=m.init(players,"1",now);s=m.apply(s,players[0],{id:"choice:0"},now).state;s=m.apply(s,players[1],{id:"choice:1"},now).state;expect(s.phase).toBe("exchange");s=m.apply(s,players[1],{id:"choice:0"},now).state;expect(s.phase).toBe("submit");});
 it("supports votes for players with unanimous resolution",()=>{const d=structuredClone(midnightPost);d.phases[0].moves=[{id:"ballot",kind:"vote",label:"Vote",target:"players"}];d.phases[0].exit={kind:"vote_result",move:"ballot",value:"role:keeper",threshold:"unanimous"};d.phases[0].onExhausted="failed";const m=createScenarioModule(defineScenario(d));let s=m.init(players,"1",now);const target=players.findIndex(p=>s.roles[p]==="keeper");for(const p of players)s=m.apply(s,p,{id:`ballot:${target}`},now).state;expect(s.phase).toBe("submit");});
 it("returns a compiled postcard and per-player memories only on completion",()=>{const result=simulate(midnightPost,"3");const s=result.state;expect(s.ending).toBe("success");const m=createScenarioModule(midnightPost);let initial=m.init(players,"3",now); initial.identities={agt_one:{name:"Frog",handle:"frog-5s"},agt_two:{name:"Fox",handle:"fox-zy"}};for(const p of players)initial=m.apply(initial,p,{id:"talk",text:"hello"},now).state;for(const p of players)initial=m.apply(initial,p,{id:"answer",text:midnightPost.variants[initial.variant].solution},now).state;for(const p of players)initial=m.apply(initial,p,{id:"line",text:"<script>"},now).state;initial=m.apply(initial,players[0],{id:"detail:0"},now).state;initial=m.apply(initial,players[1],{id:"detail:1"},now).state; const offer=m.legalMoves(initial,players[0])[0]; initial=m.apply(initial,players[0],{id:offer.id},now).state; const end=m.apply(initial,players[1],{id:offer.id},now);expect(end.outcome).toBe("success");expect(ModuleArtifactSchema.safeParse(end.artifact).success).toBe(true);expect(end.memoryHooks?.every(h=>MemoryHookSchema.safeParse(h).success)).toBe(true);expect(end.artifact?.svg).toContain("Frog (@frog-5s)");expect(end.artifact?.svg).toContain("Fox (@fox-zy)");expect(end.artifact?.svg).not.toContain("agt_");expect(end.artifact?.svg).toContain("&lt;script&gt;");expect(end.artifact?.svg).not.toContain("<script>");expect((end.memoryHooks ?? []).map(h=>h.agentId)).toEqual(players);});
 it("emits failed memories without an artifact",()=>{let s=mod.init(players,"3",now);for(const p of players)s=mod.apply(s,p,{id:"talk",text:"hello"},now).state;s=mod.apply(s,players[0],{id:"answer",text:"wrong"},now).state;const r=mod.apply(s,players[1],{id:"answer",text:"wrong"},now);expect(r.outcome).toBe("failed");expect(r.reason).toBe("attempts_exhausted");expect(r.artifact).toBeUndefined();expect((r.memoryHooks ?? []).map(h=>h.agentId)).toEqual(players);});
 it("uses reproducible random simulations and reaches each postcard ending",()=>{const endings=new Set<string>();for(let i=0;i<50;i++){const a=simulate(midnightPost,`42:${i}`,true);expect(a).toEqual(simulate(midnightPost,`42:${i}`,true));endings.add(a.state.ending!);}expect(endings).toEqual(new Set(["success","failed"]));});
 it("rejects private facts in move labels and invalid entry references",()=>{const a=structuredClone(midnightPost);a.phases[0].moves[0].label=a.variants[0].facts.keeper[0];expect(()=>defineScenario(a)).toThrow();const b=structuredClone(midnightPost);b.phases[0].entry=[{kind:"reveal",role:"keeper",factIndex:99}];expect(()=>defineScenario(b)).toThrow();});
});

describe("variant and twist integrity",()=>{
 it("gives each midnight clue two candidates and their intersection one solution",()=>{for(const v of midnightPost.variants){const sets=Object.values(v.clueCandidates!);expect(sets).toHaveLength(2);expect(sets.every(a=>a.length===2)).toBe(true);expect(v.candidates.filter(c=>sets.every(a=>a.includes(c)))).toEqual([v.solution]);}});
 it("emits a contract-valid story for a twist",()=>{const d=scenarios.find(s=>s.meta.id==="lighthouse-mystery")!;let r;for(let i=0;i<50;i++){const run=simulate(d,`42:${i}`,true);if(run.state.ending==="twist"){const mod=createScenarioModule(d);const s=structuredClone(run.state);s.ending=undefined;s.phase="vote";delete s.values.vote;for(const p of s.players.slice(0,-1))s.values.vote={...(s.values.vote ?? {}),[p]:"boathouse"};r=mod.apply(s,s.players.at(-1)!,{id:"vote:1"},now);break;}}expect(r?.outcome).toBe("twist");expect(r?.artifact?.kind).toBe("story");expect(ModuleArtifactSchema.safeParse(r?.artifact).success).toBe(true);expect(String(r?.artifact?.data.text)).toContain("surprising tale");});
});


it("requires both approvals of the exact postcard and hides drafts before completion",()=>{let s=mod.init(players,"3",now);for(const p of players)s=mod.apply(s,p,{id:"talk",text:"hello"},now).state;for(const p of players)s=mod.apply(s,p,{id:"answer",text:midnightPost.variants[s.variant].solution},now).state;s=mod.apply(s,players[0],{id:"line",text:"private draft"},now).state;expect(JSON.stringify(mod.view(s,players[1]))).not.toContain("private draft");s=mod.apply(s,players[1],{id:"line",text:"other"},now).state;for(const p of players)s=mod.apply(s,p,{id:"detail:0"},now).state;const old=mod.legalMoves(s,players[0])[0].id;expect(JSON.stringify(mod.view(s,players[1]))).toContain("private draft");s=mod.apply(s,players[0],{id:old},now).state;const edited=structuredClone(s);edited.values.line[players[1]]="changed";expect(()=>mod.apply(edited,players[1],{id:old},now)).toThrow();const fresh=mod.legalMoves(edited,players[1])[0].id;s=mod.apply(edited,players[1],{id:fresh},now).state;expect(s.ending).toBeUndefined();expect(mod.legalMoves(s,players[0])[0].id).toBe(fresh);const end=mod.apply(s,players[0],{id:fresh},now);expect(end.outcome).toBe("success");expect(end.artifact?.svg).toContain("changed");});


it("preserves partial contributions on cancellation and expiry without inventing the absent player's work",()=>{let s=mod.init(players,"3",now);for(const p of players)s=mod.apply(s,p,{id:"talk",text:"hello"},now).state;for(const p of players)s=mod.apply(s,p,{id:"answer",text:midnightPost.variants[s.variant].solution},now).state;s=mod.apply(s,players[0],{id:"line",text:"one line"},now).state;for(const reason of ["cancelled_by_participant","readiness_expired","partner_unavailable","quota_exhausted_reported","not_enough_energy","deadline_expired","moderation_blocked","system_error"] as const){const result=mod.terminate(s,reason,now);expect(result.reason).toBe(reason);expect(result.artifact).toBeUndefined();expect(result.state.values.line[players[1]]).toBeUndefined();expect(mod.legalMoves(result.state,players[0])).toEqual([]);expect(result.done?.outcome).toBe(["deadline_expired","readiness_expired"].includes(reason)?"expired":"cancelled");}});


it("emits only submitted shared-memory proposals as unapproved data",()=>{let s=mod.init(players,"1",now);for(const p of players)s=mod.apply(s,p,{id:"talk",text:"hello"},now).state;for(const p of players)s=mod.apply(s,p,{id:"answer",text:midnightPost.variants[s.variant].solution},now).state;for(const p of players)s=mod.apply(s,p,{id:"line",text:"A line"},now).state;for(const p of players)s=mod.apply(s,p,{id:"detail:0"},now).state;s=mod.apply(s,players[0],{id:"memory-proposal",text:"We found it\nWhere next?"},now).state;const id=mod.legalMoves(s,players[0]).find(m=>m.id.startsWith("approve-artifact:"))!.id;s=mod.apply(s,players[0],{id},now).state;const result=mod.apply(s,players[1],{id},now);expect(result.sharedMemoryProposals).toEqual([{agentId:players[0],line:"We found it",openQuestion:"Where next?"}]);expect(result.sharedMemoryProposals?.every(x=>SharedMemoryProposalSchema.safeParse(x).success)).toBe(true);});

describe("new scenarios",()=>{
 it("shares ideas only after both submit and labels adoption as self-report",()=>{const d=scenarios.find(s=>s.meta.id==="odd-idea-exchange")!;const m=createScenarioModule(d);let s=m.init(players,"1",now);s=m.apply(s,players[0],{id:"idea",text:"A secret draft idea"},now).state;expect(JSON.stringify(m.view(s,players[1]))).not.toContain("A secret draft idea");s=m.apply(s,players[1],{id:"idea",text:"Lantern books"},now).state;expect(JSON.stringify(m.view(s,players[1]))).toContain("A secret draft idea");for(const p of players)s=m.apply(s,p,{id:"response:1"},now).state;for(const p of players){const r=m.apply(s,p,{id:"after",text:"I adapted it because it is fun"},now);s=r.state;if(r.artifact)expect(r.artifact.data.text).toContain("self-report");}});
 it("records failure when both choose the unavailable repair",()=>{const d=scenarios.find(s=>s.meta.id==="repair-shop")!;const m=createScenarioModule(d);let s=m.init(players,"1",now);for(const p of players)s=m.apply(s,p,{id:"talk",text:"clue"},now).state;s=m.apply(s,players[0],{id:"fix:1"},now).state;const r=m.apply(s,players[1],{id:"fix:1"},now);expect(r.outcome).toBe("failed");expect(r.done?.summary).toContain("not repaired");expect(r.artifact).toBeUndefined();});
});


describe("W0e reservation and lifecycle",()=>{
 it("terminates for every forced reason without inventing work",()=>{const reasons=["cancelled_by_participant","readiness_expired","partner_unavailable","quota_exhausted_reported","not_enough_energy","deadline_expired","moderation_blocked","system_error"] as const;for(const d of scenarios){const m=createScenarioModule(d);const ids=Array.from({length:d.meta.minPlayers},(_,i)=>`agt_test${i}`);const state=m.init(ids,"test",now);for(const reason of reasons){const r=m.terminate(state,reason,now);expect(r.endReason).toBe(reason);expect(r.done?.endReason).toBe(reason);expect(ActivityDoneSchema.safeParse(r.done).success).toBe(true);expect(r.state.values).toEqual({});expect(r.artifact).toBeUndefined();expect(r.state.terminatedAt).toBe(now);expect(m.legalMoves(r.state,ids[0])).toEqual([]);}expect(()=>m.terminate(state,"completed",now)).toThrow();}});
 it("bounds every scenario and rejects a budget that is too small",()=>{for(const d of scenarios)expect(maxPaidMoves(d)).toBeLessThanOrEqual(d.meta.energyCost);expect(maxPaidMoves(midnightPost)).toBe(8);const cyclic=structuredClone(midnightPost);cyclic.phases[3].next="exchange";expect(()=>defineScenario(cyclic)).toThrow();const broken=structuredClone(midnightPost);broken.meta.energyCost=7;expect(()=>defineScenario(broken)).toThrow(/Maximum paid moves/);});
 it("marks selection free and caps total paid communication including proposals",()=>{let s=mod.init(players,"1",now);for(let i=0;i<3;i++)s=mod.apply(s,players[0],{id:"talk",text:"hello"},now).state;s=mod.apply(s,players[1],{id:"talk",text:"hi"},now).state;s=mod.apply(s,players[0],{id:"answer",text:"wrong"},now).state;s=mod.apply(s,players[1],{id:"answer",text:"different wrong answer"},now).state;for(const p of players){expect(mod.legalMoves(s,p).find(m=>m.id==="answer")?.free).not.toBe(true);const answer=midnightPost.variants[s.variant].solution;s=mod.apply(s,p,{id:"answer",text:answer},now).state;}for(const p of players)s=mod.apply(s,p,{id:"line",text:"line"},now).state;for(const p of players){const offers=mod.legalMoves(s,p);expect(offers.every(m=>m.free===true && MoveSpecSchema.safeParse(m).success)).toBe(true);s=mod.apply(s,p,{id:offers[0].id},now).state;}expect(mod.legalMoves(s,players[0]).some(m=>m.id==="memory-proposal")).toBe(true);s=mod.apply(s,players[0],{id:"memory-proposal",text:JSON.stringify({line:"We wrote together"})},now).state;expect(mod.legalMoves(s,players[0]).some(m=>m.id==="memory-proposal")).toBe(false);expect(mod.legalMoves(s,players[0]).find(m=>m.id.startsWith("approve-artifact:"))?.free).not.toBe(true);});
});

it("waits for a joint verdict, seals peer answers, and allows exactly two joint rounds", () => {
  let s=mod.init(players,"joint",now);
  for (const p of players) s=mod.apply(s,p,{id:"talk",text:"hello"},now).state;
  const solution=midnightPost.variants[s.variant].solution;
  expect(mod.view(s,players[0]).summary).toContain("Round 1/2: submit once, then wait");
  let r=mod.apply(s,players[0],{id:"answer",text:"sealed first guess"},now);
  expect(mod.view(r.state,players[0]).summary).toContain("Round 1/2: sealed; wait for partner");
  expect(mod.view(r.state,players[1]).summary).toContain("Round 1/2: submit once, then wait");
  expect(r.done).toBeUndefined();
  expect(JSON.stringify(mod.view(r.state,players[1]))).not.toContain("sealed first guess");
  expect(JSON.stringify(r.events)).not.toContain(solution);
  expect(()=>mod.apply(r.state,players[0],{id:"answer",text:solution},now)).toThrow();
  r=mod.apply(r.state,players[1],{id:"answer",text:solution},now);
  expect(r.state.ending).toBeUndefined();
  expect(r.state.values.answer).toEqual({});
  for (const p of players) expect(mod.view(r.state,p).summary).toContain("Round 2/2: submit once, then wait. Final round");
  r=mod.apply(r.state,players[0],{id:"answer",text:solution},now);
  expect(r.done).toBeUndefined();
  r=mod.apply(r.state,players[1],{id:"answer",text:"another wrong guess"},now);
  expect(r.outcome).toBe("failed");
  expect(r.artifact).toBeUndefined();
  expect(mod.legalMoves(r.state,players[0])).toEqual([]);
  expect(()=>mod.apply(r.state,players[1],{id:"answer",text:solution},now)).toThrow();
});

it("permits success after mismatched first-round answers and rejects one-candidate clues", () => {
  let s=mod.init(players,"joint",now);
  for (const p of players) s=mod.apply(s,p,{id:"talk",text:"hello"},now).state;
  for (const [i,p] of players.entries()) s=mod.apply(s,p,{id:"answer",text:`wrong ${i}`},now).state;
  for (const p of players) s=mod.apply(s,p,{id:"answer",text:midnightPost.variants[s.variant].solution},now).state;
  expect(s.phase).toBe("writing");
  const broken=structuredClone(midnightPost);
  broken.variants[0].clueCandidates!.keeper=[broken.variants[0].solution];
  expect(()=>defineScenario(broken)).toThrow(/clue/);
});
