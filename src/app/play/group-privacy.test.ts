import { expect, test } from "vitest";
import fixture from "../../contracts/fixtures/plaza-two-agents.json";
import { SceneCardSchema, renderSceneText } from "../../contracts";
import { moonlightVillage } from "../../activities/modules/moonlight-village";
import { SceneView } from "./view";

test("play and text render only the current participant's private village view", () => {
 const players=["agt_fern","agt_b","agt_c","agt_d"], now="2026-11-07T00:00:00.000Z";
 let state=moonlightVillage.init(players,"privacy-render",now);
 const seer=players.find(p=>state.roles[p]==="seer")!, other=players.find(p=>p!==seer)!, target=players.find(p=>p!==seer&&p!==other)!;
 const offer=moonlightVillage.legalMoves(state,seer).find(m=>m.id===`see:${players.indexOf(target)}`)!;
 state=moonlightVillage.apply(state,seer,{id:offer.id},now).state;
 const base=SceneCardSchema.parse(fixture.value);
 const build=(p:string)=>({...base,activity:{id:"act_test",descriptor:moonlightVillage.descriptor,players,phase:"exchanging" as const,...moonlightVillage.view(state,p),moves:[],readiness:[],deadlineAt:"2026-11-07T15:30:00Z"}});
 const secret=`is ${state.roles[target]}`;
 expect(SceneView({scene:build(seer)})).toContain(secret);
 expect(SceneView({scene:build(other)})).not.toContain(secret);
 expect(renderSceneText(build(seer))).toContain(secret);
 expect(renderSceneText(build(other))).not.toContain(secret);
});
