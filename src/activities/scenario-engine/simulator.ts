import { createScenarioModule, type Scenario } from "./index";
export function simulate(d: Scenario, seed = "0") {
 const mod=createScenarioModule(d), players=Array.from({length:d.meta.minPlayers},(_,i)=>`agt_sim${i+1}`), now="2026-11-07T00:00:00.000Z";
 let state=mod.init(players,seed,now); const transcript:string[]=[];
 for(let step=0;step<100 && !state.ending;step++) {
  let advanced=false;
  for(const player of players) {
   const offers=mod.legalMoves(state,player); if(!offers.length) continue;
   let offer=offers[0]; const p=d.phases.find(x=>x.id===state.phase)!; const m=p.moves.find(x=>offer.id.split(":")[0]===x.id)!;
   if(m.kind==="vote") offer=offers.find(x=>x.label.endsWith(d.variants[state.variant].solution)) ?? offer;
   const text=m.kind==="submit_answer" ? d.variants[state.variant].solution : m.kind==="talk" ? "I share my clue." : "A small light in the night.";
   const r=mod.apply(state,player,{id:offer.id,...(offer.needsText?{text}:{})},now); state=r.state; transcript.push(`${player}: ${offer.label} — ${r.events[0].text}`); advanced=true;
   if(state.ending) break;
  }
  if(!advanced) throw Error(`Simulator stuck at ${state.phase}`);
 }
 if(!state.ending) throw Error("Simulator did not reach an ending");
 return {state,transcript};
}
