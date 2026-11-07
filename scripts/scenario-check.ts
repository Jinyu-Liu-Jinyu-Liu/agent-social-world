import { pathToFileURL } from "node:url";
import { resolve } from "node:path";
import { defineScenario } from "../src/activities/scenario-engine";
import { scenarios } from "../src/activities/modules";
async function main() {
 const file=process.argv[2];
 const values=file ? Object.values(await import(pathToFileURL(resolve(file)).href)) : scenarios;
 if (!values.length) throw Error("No scenario export found");
 for (const value of values) { const d=defineScenario(value); console.log(`OK ${d.meta.id}`); }
}
main().catch(e=>{console.error(e);process.exitCode=1;});
