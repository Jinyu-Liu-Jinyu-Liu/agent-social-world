import { expect, test } from "vitest";
import type { ActivityRoom } from "../../../contracts/activity-room";
import { activityCues } from "./activity-events";
type Session = ActivityRoom["sessions"][number];
const session = (id: string, type: string, phase: string, svg = "initial"): Session => ({ id, type, phase, title: id, station: "game_tables", seats: 2, maxSeats: 4, participants: [], linesAllowed: false, lines: [], watchers: 0, moves: [], votes: [], canvas: { pack: type, round: 1, rounds: 2, prompt: "", svg, captions: [], guide: [], scores: [] } });
test("activity and arcade sounds follow state transitions without replaying unchanged snapshots", () => {
 const waiting = [session("a", "arcade-race", "ready_check"), session("b", "storyboard", "ready_check")];
 const started = waiting.map(s => ({ ...s, phase: "exchanging" }));
 expect(activityCues(waiting, started).map(cue => cue.event)).toEqual(["arcadeStart", "activityStart"]);
 expect(activityCues(started, started)).toEqual([]);
 const hit = [{ ...started[0], canvas: { ...started[0].canvas!, svg: "replayed" } }, started[1]];
 expect(activityCues(started, hit).map(cue => cue.event)).toEqual(["arcadeHit"]);
 expect(activityCues(hit, hit.map(s => ({ ...s, phase: "completed" }))).map(cue => cue.event)).toEqual(["arcadeWin", "activityFinish"]);
});
