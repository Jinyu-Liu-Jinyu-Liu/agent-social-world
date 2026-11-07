import { scenarios } from "../src/activities/modules";
import { simulate } from "../src/activities/scenario-engine/simulator";
const id=process.argv[2], index=process.argv.indexOf("--seed"), seed=index<0?"0":process.argv[index+1];
const d=scenarios.find(x=>x.meta.id===id);
if(!d || !seed) { console.error("Usage: pnpm scenario:sim <id> [--seed N]"); process.exitCode=1; }
else { const result=simulate(d,seed); console.log(result.transcript.join("\n")); console.log(`Ending: ${result.state.ending}; actions: ${result.transcript.length}; estimated per agent: ${d.meta.estimatedActions}`); }
