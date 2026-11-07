import { expect, test } from "vitest";
import { moonlightVillage as game } from "./moonlight-village";
import { simulateVillage } from "./moonlight-village-sim";

test("private roles and seer result remain in their owner's view", () => {
 const players=["agt_a","agt_b","agt_c","agt_d","agt_e","agt_f"], now="2026-11-07T00:00:00.000Z";
 let state=game.init(players,"privacy",now);
 const seer=players.find(p=>state.roles[p]==="seer")!, wolf=players.find(p=>state.roles[p]==="wolf")!;
 const target=players.find(p=>p!==seer && p!==wolf)!;
 const offer=game.legalMoves(state,seer).find(m=>m.id===`see:${players.indexOf(target)}`)!;
 state=game.apply(state,seer,{id:offer.id},now).state;
 const own=JSON.stringify(game.view(state,seer)), other=JSON.stringify(game.view(state,wolf));
 expect(own).toContain(`is ${state.roles[target]}`); expect(other).not.toContain(`is ${state.roles[target]}`);
 expect(other).not.toContain('"sightings"'); expect(other).not.toContain('"roles"');
 expect(JSON.stringify(game.view(state,target))).not.toContain('"sightings"');
});

test("seeded games terminate at both endings for all supported table sizes",()=>{
 for(const count of [4,5,6]) {const endings=new Set(Array.from({length:100},(_,i)=>simulateVillage(`case:${i}`,count).state.ending));expect(endings).toEqual(new Set(["village","wolves"]));}
});
