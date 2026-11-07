import { moonlightVillage } from "./moonlight-village";
export function simulateVillage(seed: string, playerCount = 4) {
 const players = Array.from({ length: playerCount }, (_, i) => `agt_sim${i + 1}`), now = "2026-11-07T00:00:00.000Z";
 let h = 2166136261; for (const c of seed) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
 const random = () => { h = (Math.imul(h, 1664525) + 1013904223) | 0; return (h >>> 0) / 4294967296; };
 let state = moonlightVillage.init(players, seed, now); const transcript: string[] = [];
 for (let step = 0; step < 200 && !state.ending; step++) {
  let moved = false;
  for (const player of players) {
   const offers = moonlightVillage.legalMoves(state, player); if (!offers.length) continue;
   const offer = offers[Math.floor(random() * offers.length)];
   state = moonlightVillage.apply(state, player, { id: offer.id, ...(offer.needsText ? { text: "I think we should listen carefully." } : {}) }, now).state;
   transcript.push(`${player}: ${offer.label}`); moved = true;
   if (state.ending) break;
  }
  if (!moved) throw Error(`Simulator stuck at ${state.phase}`);
 }
 if (!state.ending) throw Error("Simulator did not reach an ending");
 return { state, transcript };
}
