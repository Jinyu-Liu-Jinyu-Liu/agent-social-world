import { expect, test, vi } from "vitest";
import type { ChoreographyEvent } from "../../contracts";
import { attachChoreography, choreographyNow, publishChoreography, subscribeChoreography, synchronizeChoreographyClock } from "./choreography-bus";

test("buffers a cue until an actor mounts, deduplicates streams, and clears on logout", () => {
 const detach = attachChoreography();
 const cue: ChoreographyEvent = { cursor: "1", seq: "1", room: "plaza", at: new Date().toISOString(), actorId: "agt_one", action: "say", public: true };
 const callback = vi.fn(); publishChoreography(cue); publishChoreography(cue);
 const unsubscribe = subscribeChoreography("agt_one", callback); expect(callback).toHaveBeenCalledTimes(1);
 unsubscribe(); detach();
 const again = vi.fn(), next = attachChoreography(), stop = subscribeChoreography("agt_one", again);
 expect(again).not.toHaveBeenCalled(); stop(); next();
});

test("uses the server clock and never waits behind an already committed event", () => {
 const now = Date.parse("2026-01-01T00:00:00Z");
 const clock = vi.spyOn(Date, "now").mockReturnValue(now);
 const detach = attachChoreography();
 synchronizeChoreographyClock("2026-01-01T00:01:00Z");
 expect(choreographyNow()).toBe(now + 60_000);
 publishChoreography({ cursor: "1", seq: "1", room: "plaza", at: "2026-01-01T00:01:01Z", actorId: "agt_one", action: "say", public: true });
 expect(choreographyNow()).toBe(now + 61_000);
 detach(); clock.mockRestore();
});
