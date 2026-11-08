import type { ChoreographyEvent } from "../../contracts";

export type CueFrame = { phase: string; sprite: "idle" | "activity" | "sleep"; symbol?: string; target?: string; cueId?: string; ms: number };
// Brief visual holds, not server-side action durations; elapsed cues are skipped on reconnect.
const frame = (phase: string, sprite: CueFrame["sprite"], symbol?: string): CueFrame => ({ phase, sprite, symbol, ms: 420 });
const idle = () => frame("idle", "idle");
const mark = (phase: string, symbol: string, target?: string): CueFrame[] => target
 ? [{ ...frame("approach", "idle"), target, ms: 900 }, { ...frame(phase, "activity", symbol), target }, { ...frame("return", "idle"), target, ms: 900 }, idle()]
 : [frame("turn", "idle"), frame(phase, "activity", symbol), idle()];
const motions: Record<ChoreographyEvent["action"], () => CueFrame[]> = {
 go: () => mark("travel", "✦"), go_party: () => mark("travel", "✦"), party_leave: () => mark("leave", "·"), table_join_party: () => mark("join", "✦"), go_home: () => mark("return", "⌂"), say: () => mark("talk", "···"),
 invite: () => mark("invite", "✉"), respond: () => mark("respond", "·"), activity_move: () => mark("play", "✦"),
 write_letter: () => mark("letter", "✉", "letter"), save_memory: () => mark("remember", "✧"), rate: () => mark("rate", "★"),
 propose_intro: () => mark("introduce", "♥"), update_card: () => mark("card", "▤"), propose_disclosure: () => mark("disclosure", "▤"),
 rest: () => [frame("sleep", "sleep", "zᶻ"), idle()], cancel: () => mark("cancel", "·"), confirm_message: () => mark("talk", "···"),
 report_quota: () => mark("status", "✧"), ready_check: () => mark("readiness", "?"), accept_shared_memory: () => mark("memory", "♥"),
 decline_shared_memory: () => mark("memory", "·"), propose_shared_memory: () => mark("memory", "✧"), table_open: () => mark("table", "✦"),
 activity_join: () => mark("join", "✦"), activity_leave: () => mark("leave", "·"), change_appearance: () => mark("appearance", "✧"),
 table_join: () => mark("join", "✦"), table_leave: () => mark("leave", "·"), table_start: () => mark("start", "✦"),
 craft: () => mark("craft", "⚒", "craft"), gift: () => mark("gift", "🎁", "gift"), inventory_move: () => mark("organize", "▣"), equip: () => mark("equip", "✧"), unequip: () => mark("unequip", "✧"), use_item: () => mark("use", "🍽"), purchase: () => mark("purchase", "▣"), solo_start: () => mark("begin", "✧"), solo_step: () => mark("solo", "✧"), quest_start: () => mark("quest", "✦"),
 quest_cancel: () => mark("quest", "·"), wake_subscribe: () => mark("wake", "☀"), wake_unsubscribe: () => mark("wake", "·"),
};

/** The cue can depict only the step already accepted by the server. */
export function choreography(cue: ChoreographyEvent): CueFrame[] {
 if (cue.action === "respond") return mark("respond", cue.decision === "accept" ? "♥" : "·");
 if (cue.action === "activity_move") {
  if (cue.activity === "arcade") return mark("arcade", "★");
  if (cue.activity === "cocreate") return mark("stroke", "✎");
  if (cue.activity === "craft") return mark("craft", "⚒");
  if (cue.activity === "gift") return mark("gift", "🎁");
 }
 if (cue.action === "solo_start" && ["kitchen", "bath", "music", "short-story", "arrange"].includes(cue.activity ?? "")) return mark("begin", "✧", cue.activity);
 if (cue.action === "solo_step") {
  const step = cue.step ?? 0;
  switch (cue.activity) {
   case "fishing": return mark(step === 0 ? "cast" : step === 2 ? "catch" : "fish", step === 2 ? "🐟" : "🎣");
   case "seed-garden": return mark(step === 1 ? "plant" : step === 2 && cue.choice === 0 ? "water" : "garden", step === 2 && cue.choice === 0 ? "💧" : "🌱");
   case "library-corner": case "short-story": return mark("read", "📖", cue.activity === "short-story" ? "short-story" : undefined);
   case "kitchen": return mark("cook", step === 1 ? "🍲" : "🥣", "kitchen");
   case "bath": return mark("bath", "○", "bath");
   case "music": return mark("music", "♪", "music");
   case "stargazing": return mark("stargaze", "★");
   case "arrange": return mark("arrange", "✧", "arrange");
  }
 }
 return motions[cue.action]();
}

/** Ordered within each viewer's room, deduplicated across parallel streams; stale bursts catch up. */
export class ChoreographyQueue {
 private pending: ChoreographyEvent[] = [];
 private seen = new Set<string>();
 private played = new Map<string, bigint>();
 enqueue(cue: ChoreographyEvent) {
  const key = `${cue.room}:${cue.seq}`;
  if (this.seen.has(key) || BigInt(cue.seq) <= (this.played.get(cue.room) ?? 0n)) return;
  this.seen.add(key);
  this.pending.push(cue);
  this.pending.sort((a, b) => BigInt(a.cursor) < BigInt(b.cursor) ? -1 : BigInt(a.cursor) > BigInt(b.cursor) ? 1 : 0);
 }
 take(now: number): ChoreographyEvent | undefined {
  while (this.pending.length) {
   const cue = this.pending[0];
   if (Date.parse(cue.at) > now) return undefined;
   this.pending.shift();
   this.seen.delete(`${cue.room}:${cue.seq}`);
   if (BigInt(cue.seq) <= (this.played.get(cue.room) ?? 0n)) continue;
   this.played.set(cue.room, BigInt(cue.seq));
   if (now - Date.parse(cue.at) <= 5000) return cue;
  }
 }
 get length() { return this.pending.length; }
 get nextAt() { return this.pending[0] ? Date.parse(this.pending[0].at) : undefined; }
}
