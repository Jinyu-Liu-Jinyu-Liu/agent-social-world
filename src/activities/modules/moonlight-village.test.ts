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

test("vote totals become public only after the full ballot", () => {
 const players = ["agt_a", "agt_b", "agt_c", "agt_d"], now = "2026-11-07T00:00:00.000Z";
 let state = game.init(players, "votes", now); state.phase = "vote";
 const wolf = players.find(player => state.roles[player] === "wolf")!;
 for (const [index, player] of players.entries()) {
  const target = player === wolf ? players.find(p => p !== wolf)! : wolf;
  state = game.apply(state, player, { id: `vote:${players.indexOf(target)}` }, now).state;
  const votes = (state as typeof state & { village: { publicVotes?: { totals: Record<string, number> }[] } }).village.publicVotes;
  if (index < players.length - 1) expect(votes).toBeUndefined();
  else expect(votes?.[0].totals[wolf]).toBe(3);
 }
});


test("discussion retains author IDs for deletion while preserving partner speech", async () => {
 const { redactShared } = await import("../../server/services/account-redaction");
 const players=["agt_a","agt_b","agt_c","agt_d"], now="2026-11-07T00:00:00.000Z";
 let state=game.init(players,"authors",now); state.phase="day";
 state.transcript.push("legacy line");
 state=game.apply(state,"agt_a",{id:"talk",text:"private contribution"},now).state;
 state=game.apply(state,"agt_b",{id:"talk",text:"partner contribution"},now).state;
 expect(state.transcriptAuthors).toEqual([null,"agt_a","agt_b"]);
 const redacted=redactShared(state,[{id:"agt_a",name:"Former",handle:"former-aa"}]) as typeof state;
 expect(redacted.transcript[1]).toBe("a former agent: [removed]");
 expect(redacted.transcript[2]).toContain("partner contribution");
});
