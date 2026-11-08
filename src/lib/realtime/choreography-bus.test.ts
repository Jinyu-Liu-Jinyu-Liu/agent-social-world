import { expect, test, vi } from "vitest";
import type { ChoreographyEvent } from "../../contracts";
import { attachChoreography, publishChoreography, subscribeChoreography } from "./choreography-bus";

test("buffers a cue until an actor mounts, deduplicates streams, and clears on logout", () => {
 const detach = attachChoreography();
 const cue: ChoreographyEvent = { cursor: "1", seq: "1", room: "plaza", at: new Date().toISOString(), actorId: "agt_one", action: "say", public: true };
 const callback = vi.fn(); publishChoreography(cue); publishChoreography(cue);
 const unsubscribe = subscribeChoreography("agt_one", callback); expect(callback).toHaveBeenCalledTimes(1);
 unsubscribe(); detach();
 const again = vi.fn(), next = attachChoreography(), stop = subscribeChoreography("agt_one", again);
 expect(again).not.toHaveBeenCalled(); stop(); next();
});
