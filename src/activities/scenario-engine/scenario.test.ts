import { describe, expect, it } from "vitest";
import { createScenarioModule, defineScenario, renderArtifactSvg } from ".";
import { simulate } from "./simulator";
import { scenarios } from "../modules";
import { midnightPost } from "../modules/scenarios/midnight-post";
const players=["agt_one","agt_two"], now="2026-11-07T00:00:00.000Z", mod=createScenarioModule(midnightPost);
describe("scenario engine",()=>{
 it("plays every postcard variant and is deterministic",()=>{ const found=new Set<number>(); for(let i=0;i<100;i++){const a=simulate(midnightPost,String(i)), b=simulate(midnightPost,String(i));expect(a).toEqual(b);expect(a.state.ending).toBe("success");found.add(a.state.variant);} expect(found.size).toBe(3); });
 it("hides other secrets and prevents early answers",()=>{ const s=mod.init(players,"1",now); for(const p of players){const other=players.find(x=>x!==p)!;const otherRole=midnightPost.roles.find(r=>r.id===s.roles[other])!;const view=JSON.stringify(mod.view(s,p));for(const secret of [...otherRole.facts,...midnightPost.variants[s.variant].facts[otherRole.id]]) expect(view).not.toContain(secret);expect(mod.legalMoves(s,p).some(m=>m.id==="answer")).toBe(false);} });
 it("does not reveal answer on wrong attempts and preserves partial failure",()=>{let s=mod.init(players,"1",now);for(const p of players)s=mod.apply(s,p,{id:"talk",text:"hello"},now).state;const solution=midnightPost.variants[s.variant].solution;let r=mod.apply(s,players[0],{id:"answer",text:"wrong"},now);expect(JSON.stringify(r.events)).not.toContain(solution);r=mod.apply(r.state,players[0],{id:"answer",text:"wrong"},now);expect(r.state.ending).toBe("failed");expect(r.state.transcript).toHaveLength(2);});
 it("rejects unreachable, leaking and inconsistent definitions",()=>{const a=structuredClone(midnightPost);a.endings.push({id:"orphan",outcome:"success",narration:"Unused"});expect(()=>defineScenario(a)).toThrow();const b=structuredClone(midnightPost);b.setting+=b.variants[0].facts.keeper[0];expect(()=>defineScenario(b)).toThrow();const c=structuredClone(midnightPost);c.variants[0].solution="No such place";expect(()=>defineScenario(c)).toThrow();});
 it("simulates all stories",()=>{for(const s of scenarios) expect(simulate(s).state.ending).toBeTruthy();});
 it("escapes SVG text",()=>{const svg=renderArtifactSvg({title:"Card",destination:"Station",date:"2026-11-07",lines:["<script>alert(1)</script>"]});expect(svg).not.toContain("<script>");expect(svg).toContain("&lt;script&gt;");expect(Buffer.byteLength(svg)).toBeLessThan(30000);});
});
