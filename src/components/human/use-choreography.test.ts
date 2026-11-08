// @vitest-environment jsdom
import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { attachChoreography, publishChoreography } from "../../lib/realtime/choreography-bus";
import type { ChoreographyEvent } from "../../contracts";
import { useChoreography } from "./use-choreography";

afterEach(() => { cleanup(); vi.useRealTimers(); });
test("plays only events for the character's confirmed room", () => {
 vi.useFakeTimers(); const detach = attachChoreography();
 const cue: ChoreographyEvent = { cursor: "1", seq: "1", room: "home:living_room", at: new Date().toISOString(), actorId: "agt_fox", action: "solo_step", activity: "music", step: 0, choice: 0, public: false };
 const hook = renderHook(({ room }) => useChoreography("agt_fox", room), { initialProps: { room: "home:kitchen" } });
 act(() => { publishChoreography(cue); vi.advanceTimersByTime(100); });
 expect(hook.result.current).toBeUndefined();
 hook.rerender({ room: "home:living_room" });
 act(() => { vi.advanceTimersByTime(100); });
 expect(hook.result.current?.phase).toBe("approach");
 hook.unmount(); detach();
});
