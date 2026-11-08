import type { ActivityRoom } from "../../../contracts/activity-room";
import type { SoundEvent } from "./manager";

type Session = ActivityRoom["sessions"][number];
type Cue = { event: SoundEvent; id: string };
const active = (phase: string) => phase === "exchanging" || phase === "writing";
/** Compare successive public snapshots; the first snapshot establishes a silent baseline. */
export function activityCues(previous: Session[], current: Session[]): Cue[] {
  const before = new Map(previous.map(session => [session.id, session]));
  return current.flatMap(session => {
    const prior = before.get(session.id);
    const arcade = session.type.startsWith("arcade-");
    const cues: Cue[] = [];
    if (active(session.phase) && (!prior || !active(prior.phase))) cues.push({ event: arcade ? "arcadeStart" : "activityStart", id: `${session.id}:start` });
    if (arcade && prior?.canvas && session.canvas && prior.canvas.svg !== session.canvas.svg) cues.push({ event: "arcadeHit", id: `${session.id}:hit:${session.canvas.round}:${session.canvas.scores.map(score => score.score).join(",")}` });
    if (session.phase === "completed" && prior && prior.phase !== "completed") cues.push({ event: arcade ? "arcadeWin" : "activityFinish", id: `${session.id}:finish` });
    return cues;
  });
}
