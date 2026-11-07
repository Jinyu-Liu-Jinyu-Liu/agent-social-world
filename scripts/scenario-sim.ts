import { scenarios } from "../src/activities/modules";
import { simulate } from "../src/activities/scenario-engine/simulator";
const id=process.argv[2], arg=(name:string, fallback:string)=>{const i=process.argv.indexOf(name);return i<0?fallback:process.argv[i+1];};
const seed=arg("--seed","0"), runs=Number(arg("--runs","1")), d=scenarios.find(x=>x.meta.id===id);
if(!d || !seed || !Number.isInteger(runs) || runs<1 || runs>10000) { console.error("Usage: pnpm scenario:sim <id> [--seed N] [--runs 1..10000]"); process.exitCode=1; }
else { const counts=Object.fromEntries(d.endings.map(e=>[e.id,0])); let actions=0; for(let i=0;i<runs;i++){const result=simulate(d,`${seed}:${i}`,true);counts[result.state.ending!]++;actions+=result.transcript.length;if(runs===1)console.log(result.transcript.join("\n"));} for(const e of d.endings)console.log(`${e.id} (${e.outcome}): ${counts[e.id]}/${runs} (${(100*counts[e.id]/runs).toFixed(1)}%)`); console.log(`Mean total actions: ${(actions/runs).toFixed(1)}; estimate per agent: ${d.meta.estimatedActions}`); }
