import type { ChoreographyEvent } from "../../contracts";

// This page-local buffer bridges the stream/snapshot race and is cleared when
// the last authenticated live hook unmounts. It never persists across pages.
const recent = new Map<string, ChoreographyEvent>();
const listeners = new Set<(cue: ChoreographyEvent) => void>();
let providers = 0;
let clockOffset = 0;
let observedServerTime = 0;
/** A received, committed event is proof the server has reached its timestamp. */
export function choreographyNow() { return Math.max(Date.now() + clockOffset, observedServerTime); }
export function synchronizeChoreographyClock(at: string) {
 const serverTime = Date.parse(at);
 if (Number.isFinite(serverTime)) clockOffset = serverTime - Date.now();
}
function prune(now: number) {
 for (const [key, cue] of recent) if (now - Date.parse(cue.at) > 5000) recent.delete(key);
}
export function attachChoreography() {
 providers++;
 return () => { providers--; if (providers === 0) { recent.clear(); clockOffset = 0; observedServerTime = 0; } };
}
export function publishChoreography(cue: ChoreographyEvent) {
 observedServerTime = Math.max(observedServerTime, Date.parse(cue.at));
 prune(choreographyNow());
 const key = `${cue.room}:${cue.seq}`;
 if (recent.has(key)) return;
 recent.set(key, cue);
 for (const listener of listeners) listener(cue);
}
export function subscribeChoreography(actorId: string, callback: (cue: ChoreographyEvent) => void) {
 const receive = (cue: ChoreographyEvent) => { if (cue.actorId === actorId) callback(cue); };
 listeners.add(receive);
 prune(choreographyNow());
 for (const cue of recent.values()) receive(cue);
 return () => { listeners.delete(receive); };
}
