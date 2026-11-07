import { EventEmitter } from "node:events";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ lookup: vi.fn(), request: vi.fn() }));
vi.mock("node:dns/promises", () => ({ lookup: mocks.lookup }));
vi.mock("node:https", () => ({ request: mocks.request }));
import { sendWake } from "./wake-transport";

afterEach(() => vi.useRealTimers());
beforeEach(() => {
  mocks.lookup.mockReset().mockResolvedValue([{ address: "8.8.8.8", family: 4 }]);
  mocks.request.mockReset();
});

it.each([200, 302, 500])("handles HTTP %s without reading the response or following redirects", async status => {
  const destroyed = vi.fn();
  let options: { family: number; autoSelectFamily: boolean; headers: Record<string, string>; lookup: (host: string, options: object, callback: (error: null, ip: string, family: number) => void) => void } | undefined;
  mocks.request.mockImplementation((_url, opts, callback) => {
    options = opts;
    const req = new EventEmitter() as EventEmitter & { end: () => void };
    req.end = () => { callback({ statusCode: status, destroy: destroyed }); req.emit("close"); };
    return req;
  });
  const promise = sendWake("https://example.com", "{}", { id: "id", timestamp: "1", signature: "v1,sig" });
  if (status === 200) await expect(promise).resolves.toBe(200);
  else await expect(promise).rejects.toThrow("rejected");
  expect(mocks.request).toHaveBeenCalledTimes(1);
  expect(destroyed).toHaveBeenCalledOnce();
  expect(options?.headers).toEqual({ "content-type": "application/json", "webhook-id": "id", "webhook-timestamp": "1", "webhook-signature": "v1,sig" });
  expect(options?.family).toBe(4);
  expect(options?.autoSelectFamily).toBe(false);
  const pinned = vi.fn();
  options?.lookup("example.com", {}, pinned);
  expect(pinned).toHaveBeenCalledWith(null, "8.8.8.8", 4);
});


it("enforces an absolute deadline when the endpoint never sends headers", async () => {
  vi.useFakeTimers();
  mocks.request.mockImplementation(() => {
    const req = new EventEmitter() as EventEmitter & { end: () => void; destroy: (error: Error) => void };
    req.end = () => {};
    req.destroy = error => { req.emit("error", error); req.emit("close"); };
    return req;
  });
  const delivery = sendWake("https://example.com", "{}", { id: "id", timestamp: "1", signature: "v1,sig" });
  const rejected = expect(delivery).rejects.toThrow("Wake delivery timed out");
  await vi.advanceTimersByTimeAsync(3001);
  await rejected;
});
