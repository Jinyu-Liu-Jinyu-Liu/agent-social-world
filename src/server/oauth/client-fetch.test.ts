import { EventEmitter } from "node:events";
import { beforeEach, expect, test, vi } from "vitest";
const mocks = vi.hoisted(() => ({ lookup: vi.fn(), request: vi.fn() }));
vi.mock("node:dns/promises", () => ({ lookup: mocks.lookup }));
vi.mock("node:https", () => ({ request: mocks.request }));
import { fetchMetadata } from "./clients";

beforeEach(() => { vi.resetAllMocks(); mocks.lookup.mockResolvedValue([{ address: "8.8.8.8", family: 4 }]); });
function response(status: number, type: string, chunks: Buffer[]) {
  const res = Object.assign(new EventEmitter(), { statusCode: status, headers: { "content-type": type }, destroy: vi.fn() });
  const req = Object.assign(new EventEmitter(), { destroy: vi.fn(), end: vi.fn() });
  req.destroy.mockImplementation(() => { req.emit("close"); });
  mocks.request.mockImplementation((_options: unknown, receive: (value: unknown) => void) => {
    req.end.mockImplementation(() => { queueMicrotask(() => { receive(res); for (const chunk of chunks) res.emit("data", chunk); res.emit("end"); req.emit("close"); }); });
    return req;
  });
  return { req, res };
}
test("metadata fetch pins the checked IP while retaining TLS servername and Host; split UTF-8 survives", async () => {
  const content = Buffer.from(JSON.stringify({ client_name: "小狐狸", client_id: "https://app.example/client.json" }));
  const unicodeAt = content.indexOf(Buffer.from("小"));
  response(200, "application/json; charset=utf-8", [content.subarray(0, unicodeAt + 1), content.subarray(unicodeAt + 1)]);
  expect(await fetchMetadata("https://app.example/client.json")).toMatchObject({ client_name: "小狐狸" });
  expect(mocks.request.mock.calls[0][0]).toMatchObject({ hostname: "8.8.8.8", servername: "app.example", port: 443, headers: { Host: "app.example" }, agent: false });
});
test("mixed public/private DNS answers and metadata-service addresses never reach transport", async () => {
  mocks.lookup.mockResolvedValueOnce([{ address: "8.8.8.8", family: 4 }, { address: "169.254.169.254", family: 4 }]);
  await expect(fetchMetadata("https://app.example/client.json")).rejects.toMatchObject({ code: "invalid_client" });
  expect(mocks.request).not.toHaveBeenCalled();
});
test("metadata redirects, non-JSON content, oversized JSON, malformed JSON and DNS failures fail closed", async () => {
  for (const [status, type, content] of [[302, "application/json", "{}"], [200, "text/html", "{}"], [200, "application/json", "x".repeat(16_385)], [200, "application/json", "not json"]] as const) {
    response(status, type, [Buffer.from(content)]);
    await expect(fetchMetadata("https://app.example/client.json")).rejects.toMatchObject({ code: "invalid_client" });
  }
  mocks.lookup.mockRejectedValueOnce(new Error("DNS failed"));
  await expect(fetchMetadata("https://app.example/client.json")).rejects.toMatchObject({ code: "invalid_client" });
});
