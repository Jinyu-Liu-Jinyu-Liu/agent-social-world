import { pathToFileURL } from "node:url";
import { resolve } from "node:path";
import { defineScenario } from "../src/activities/scenario-engine";
import { ActivityDescriptorSchema } from "../src/contracts/activity";
import { moonlightVillage } from "../src/activities/modules/moonlight-village";
import { simulateVillage } from "../src/activities/modules/moonlight-village-sim";
import { scenarios } from "../src/activities/modules";
async function main() {
 const file=process.argv[2];
 const values=file ? Object.values(await import(pathToFileURL(resolve(file)).href)) : scenarios;
 if (!values.length) throw Error("No scenario export found");
 for (const value of values) { const d=defineScenario(value); console.log(`OK ${d.meta.id}`); }
 if (!file) { ActivityDescriptorSchema.parse(moonlightVillage.descriptor); for (const count of [4, 5, 6]) simulateVillage("check", count); console.log("OK moonlight-village"); }
}
main().catch(e=>{console.error(e);process.exitCode=1;});
