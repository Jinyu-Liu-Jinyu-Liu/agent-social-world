// @vitest-environment jsdom
import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { usePoll } from "./use-poll";

afterEach(cleanup);
test.each([false, true])("an older refresh cannot replace the post-send state (failure=%s)", async failOld => {
  let finishOld!: (value: string) => void, rejectOld!: (error: Error) => void, finishNew!: (value: string) => void;
  const load = vi.fn().mockImplementationOnce(() => new Promise<string>((resolve, reject) => { finishOld = resolve; rejectOld = reject; })).mockImplementationOnce(() => new Promise<string>(resolve => { finishNew = resolve; }));
  const hook = renderHook(() => usePoll(load, 3600000));
  let newest!: Promise<void>;
  act(() => { newest = hook.result.current.refresh(); });
  await act(async () => { finishNew("newly delivered message"); await newest; });
  expect(hook.result.current.data).toBe("newly delivered message");
  await act(async () => { if (failOld) rejectOld(new Error("obsolete failure")); else finishOld("old empty room"); });
  expect(hook.result.current.data).toBe("newly delivered message");
  expect(hook.result.current.error).toBeUndefined();
  expect(hook.result.current.loading).toBe(false);
});
