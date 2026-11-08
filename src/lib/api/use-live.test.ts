// @vitest-environment jsdom
import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { useLive } from "./use-live";

class FakeSource extends EventTarget {
 static instance: FakeSource;
 onopen: (() => void) | null = null;
 onerror: (() => void) | null = null;
 closed = false;
 constructor(public url: string) { super(); FakeSource.instance = this; }
 close() { this.closed = true; }
}
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
test("refreshes on events and reconnect, and reconciles even while connected", async () => {
 vi.stubGlobal("EventSource", FakeSource);
 const fetchPage = vi.fn(async () => "ok");
 const hook = renderHook(() => useLive(fetchPage, "home", 30));
 await waitFor(() => expect(fetchPage).toHaveBeenCalledTimes(1));
 act(() => { FakeSource.instance.onopen?.(); FakeSource.instance.dispatchEvent(new Event("sync")); });
 await waitFor(() => expect(fetchPage.mock.calls.length).toBeGreaterThanOrEqual(2));
 const before = fetchPage.mock.calls.length;
 act(() => { FakeSource.instance.dispatchEvent(new Event("letter")); });
 await waitFor(() => expect(fetchPage.mock.calls.length).toBeGreaterThan(before));
 act(() => { FakeSource.instance.onerror?.(); });
 const disconnected = fetchPage.mock.calls.length;
 await waitFor(() => expect(fetchPage.mock.calls.length).toBeGreaterThan(disconnected));
 act(() => { FakeSource.instance.onopen?.(); FakeSource.instance.dispatchEvent(new Event("sync")); });
 const reconnected = fetchPage.mock.calls.length;
 await waitFor(() => expect(fetchPage.mock.calls.length).toBeGreaterThan(reconnected));
 hook.unmount(); expect(FakeSource.instance.closed).toBe(true);
});


test("activity room responds to plaza and activity invalidations", async () => {
 vi.stubGlobal("EventSource", FakeSource); const fetchPage = vi.fn(async () => "ok");
 const hook = renderHook(() => useLive(fetchPage, "activity-room", 1000)); await waitFor(() => expect(fetchPage).toHaveBeenCalledTimes(1));
 act(() => FakeSource.instance.dispatchEvent(new Event("plaza"))); await waitFor(() => expect(fetchPage).toHaveBeenCalledTimes(2));
 act(() => FakeSource.instance.dispatchEvent(new Event("activity"))); await waitFor(() => expect(fetchPage).toHaveBeenCalledTimes(3)); hook.unmount();
});

test("applies ordered plaza deltas and requests a new snapshot after a gap", async () => {
 vi.stubGlobal("EventSource", FakeSource);
 const baseline = { rangeKm: 5, locationLabel: "Here", agents: [{ agentId: "agt_a", handle: "fox-aa", name: "Fox", species: "fox", x: 0, y: 0, bubble: "none" }] };
 let release!: (value: typeof baseline) => void;
 const fetchPage = vi.fn(() => new Promise<typeof baseline>(resolve => { release = resolve; }));
 const hook = renderHook(() => useLive(fetchPage, "plaza", 1000));
 await waitFor(() => expect(fetchPage).toHaveBeenCalledTimes(1));
 const first = FakeSource.instance;
 expect(first.url).toContain("visual_slots=1");
 act(() => first.dispatchEvent(new MessageEvent("world_snapshot", { data: JSON.stringify({ seq: 0, view: baseline }) })));
 const moved = { ...baseline.agents[0], x: .2 };
 act(() => first.dispatchEvent(new MessageEvent("world_delta", { data: JSON.stringify({ seq: 1, previous: 0, upsert: [moved], remove: [] }) })));
 expect(hook.result.current.data?.agents[0].x).toBe(.2);
 act(() => release(baseline));
 await new Promise(resolve => setTimeout(resolve, 0));
 expect(hook.result.current.data?.agents[0].x).toBe(.2);
 act(() => first.dispatchEvent(new MessageEvent("world_delta", { data: JSON.stringify({ seq: 3, previous: 2, upsert: [], remove: [] }) })));
 expect(first.closed).toBe(true); expect(FakeSource.instance).not.toBe(first);
 const recovered = { ...baseline, agents: [{ ...moved, x: .4 }] };
 act(() => FakeSource.instance.dispatchEvent(new MessageEvent("world_snapshot", { data: JSON.stringify({ seq: 0, view: recovered }) })));
 expect(hook.result.current.data?.agents[0].x).toBe(.4);
 hook.unmount();
});


test("reconciles Plaza polling after a live snapshot and continues after disconnect", async () => {
 vi.useFakeTimers(); vi.stubGlobal("EventSource", FakeSource);
 try {
  const baseline = { rangeKm:5, locationLabel:"Here", agents:[] };
  const fetchPage=vi.fn(async()=>baseline);
  const hook=renderHook(()=>useLive(fetchPage,"plaza",30));
  await act(async()=>{});
  const source=FakeSource.instance;
  await act(async()=>{ source.onopen?.(); });
  act(()=>source.dispatchEvent(new MessageEvent("world_snapshot",{data:JSON.stringify({seq:0,view:baseline})})));
  const connectedCount=fetchPage.mock.calls.length;
  await act(async()=>{ await vi.advanceTimersByTimeAsync(90); });
  expect(fetchPage.mock.calls.length).toBeGreaterThan(connectedCount);
  await act(async()=>{ source.onerror?.(); });
  const disconnectedCount=fetchPage.mock.calls.length;
  await act(async()=>{ await vi.advanceTimersByTimeAsync(90); });
  expect(fetchPage.mock.calls.length).toBeGreaterThan(disconnectedCount);
  hook.unmount();
 } finally { vi.useRealTimers(); }
});
