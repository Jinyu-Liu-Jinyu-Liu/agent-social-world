import { createScenarioModule, type Scenario } from "./index";
function generator(seed:string) { let h=2166136261; for(const c of seed) h=Math.imul(h^c.charCodeAt(0),16777619); return () => { h+=0x6D2B79F5; let t=h; t=Math.imul(t^(t>>>15),t|1); t^=t+Math.imul(t^(t>>>7),t|61); return ((t^(t>>>14))>>>0)/4294967296; }; }
/** Scripted players can optionally make seeded random decisions, including wrong answers. */
export function simulate(d: Scenario, seed = "0", random = false) {
 const mod=createScenarioModule(d), players=Array.from({length:d.meta.minPlayers},(_,i)=>`agt_sim${i+1}`), now="2026-11-07T00:00:00.000Z", rng=generator(seed);
 let state=mod.init(players,seed,now); const transcript:string[]=[];
 for(let step=0;step<200 && !state.ending;step++) {
  let advanced=false;
  for(const player of players) {
   const offers=mod.legalMoves(state,player); if(!offers.length) continue;
   let offer=offers[random?Math.floor(rng()*offers.length):0]; const p=d.phases.find(x=>x.id===state.phase)!; const m=p.moves.find(x=>offer.id.split(":")[0]===x.id)!;
   if(!random && m.kind==="vote") offer=offers.find(x=>x.label.endsWith(d.variants[state.variant].solution)) ?? offer;
   const text=m.kind==="propose_memory" ? JSON.stringify({line:"We solved a puzzle.",openQuestion:"Where next?"}) : m.kind==="submit_answer" ? (random && rng()<0.35 ? "incorrect guess" : d.variants[state.variant].solution) : m.kind==="talk" ? "I share my clue." : "A small light in the night.";
   const r=mod.apply(state,player,{id:offer.id,...(offer.needsText?{text}:{})},now); state=r.state; transcript.push(`${player}: ${offer.label} — ${r.events[0].text}`); advanced=true;
   if(state.ending) break;
  }
  if(!advanced) throw Error(`Simulator stuck at ${state.phase}`);
 }
 if(!state.ending) throw Error("Simulator did not reach an ending");
 return {state,transcript};
}
