import type { ActivityRoom } from "../../contracts/activity-room";
import type { ChoreographyEvent } from "../../contracts/choreography";

export type Session = ActivityRoom["sessions"][number];
export type BroadcastEffect = "speed-lines" | "impact" | "focus-lines" | "sweat" | "exclamation" | "question" | "sparkles" | "hearts" | "storm-cloud" | "squash-stretch" | "title-card";
export type PublicAction = { id: string; activityId: string; actorId?: string; kind: "launch" | "dash" | "hit" | "catch" | "decisive" | "sweat" | "surprise" | "question" | "sparkles" | "hearts" | "storm" | "jump" | "win" };
export type Moment = { before: Session; after: Session; frame: "wide" | "canvas" | "actor"; effect: BroadcastEffect; actorId?: string; title?: string };

/** Resource names are stable; missing files show a labeled placeholder. */
export function familyFor(type: string): string {
  const families: Record<string, string> = {
    "paper-airplane": "paper-airplane", storyboard: "storyboard", "guess-drawing": "guess-drawing", "draw-together": "draw-together",
    "arcade-race": "arcade-race", "arcade-stars": "arcade-stars", "midnight-post": "midnight-post", "lighthouse-mystery": "lighthouse-mystery",
    "firefly-class": "firefly-class", "repair-shop": "repair-shop", "odd-idea-exchange": "odd-idea-exchange", "tutoring-room": "tutoring-room",
    "teach-each-other": "teach-each-other", "moonlight-village": "moonlight-village", fishing: "fishing", stargazing: "stargazing",
    "seed-garden": "seed-garden", "library-corner": "library-corner",
  };
  return families[type] ?? "generic";
}
export const backgroundPath = (type: string) => `/assets/activity-broadcast/scenes/${familyFor(type)}.png`;
export const effectPath = (effect: BroadcastEffect) => `/assets/activity-broadcast/effects/${effect}.png`;

/** Only public state fields indicate a moment; watchers and participant text do not. */
export function momentKey(table: Session): string {
  return JSON.stringify([table.phase, table.stage, table.moves.map(m => [m.completed, m.total]), table.votes.map(v => v.totals.map(t => t.count)), table.canvas?.round, table.canvas?.svg, table.result]);
}
export function sameAudience(a: Session, b: Session): boolean {
  return a.id === b.id && a.linesAllowed === b.linesAllowed && JSON.stringify(a.participants) === JSON.stringify(b.participants);
}
/** Do not infer an actor, a launch, a hit, a catch, or a win from a snapshot. */
export function snapshotMoment(before: Session, after: Session): Moment | undefined {
  if (!sameAudience(before, after) || momentKey(before) === momentKey(after)) return undefined;
  const complete = before.phase !== "completed" && after.phase === "completed";
  const canvasChanged = !!after.canvas && (before.canvas?.svg !== after.canvas.svg || before.canvas?.round !== after.canvas.round);
  return { before, after, frame: canvasChanged ? "canvas" : "wide", effect: complete ? "title-card" : "focus-lines", ...(complete ? { title: "Activity completed" } : {}) };
}
/** Adapter for future whitelisted, server-projected action events; never accept text as a title. */
export function actionMoment(action: PublicAction, table: Session): Moment | undefined {
  if (action.activityId !== table.id || (action.actorId && !table.participants.includes(action.actorId))) return undefined;
  const effects: Record<PublicAction["kind"], BroadcastEffect> = { launch: "speed-lines", dash: "speed-lines", hit: "impact", catch: "impact", decisive: "focus-lines", sweat: "sweat", surprise: "exclamation", question: "question", sparkles: "sparkles", hearts: "hearts", storm: "storm-cloud", jump: "squash-stretch", win: "title-card" };
  if (!Object.hasOwn(effects, action.kind)) return undefined;
  const effect = effects[action.kind];
  if (!effect) return undefined;
  return { before: table, after: table, frame: action.actorId ? "actor" : "wide", effect, ...(action.actorId ? { actorId: action.actorId } : {}), ...(action.kind === "win" ? { title: "A win!" } : {}) };
}

/** The server exposes actor and accepted activity move, but no specific move result. */
export function choreographyMoment(cue: ChoreographyEvent, table: Session): Moment | undefined {
  if (cue.room !== `activity:${table.id}` || cue.action !== "activity_move" || !table.participants.includes(cue.actorId)) return undefined;
  return { before: table, after: table, frame: "actor", effect: "focus-lines", actorId: cue.actorId };
}
