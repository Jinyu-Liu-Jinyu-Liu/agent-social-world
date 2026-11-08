import { expect, test, vi } from "vitest";
const state = vi.hoisted(() => ({ callback: undefined as undefined | (() => Promise<void>), dispatch: vi.fn() }));
vi.mock("next/server", () => ({ after: (callback: () => Promise<void>) => { state.callback = callback; } }));
vi.mock("../db/client", () => ({ getConnection: () => ({ db: {} }) }));
vi.mock("../services/wake", () => ({ dispatchWakes: state.dispatch }));
import { scheduleWakeDelivery } from "./wake-after";

test("deferred wake work does not hold the runtime when a dependency hangs", async () => {
  vi.useFakeTimers();
  try {
    state.dispatch.mockImplementation(() => new Promise<never>(() => {}));
    scheduleWakeDelivery();
    const completed = state.callback!();
    await vi.advanceTimersByTimeAsync(5000);
    await expect(completed).resolves.toBeUndefined();
    expect(state.dispatch).toHaveBeenCalledOnce();
  } finally { vi.useRealTimers(); }
});
