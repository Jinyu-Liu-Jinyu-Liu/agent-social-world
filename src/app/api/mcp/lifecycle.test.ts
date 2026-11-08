import { expect, test } from "vitest";
import { watchMcpRequest, MCP_WATCHDOG_MS } from "./lifecycle";

const token = "secret-bearer-token-should-never-appear";
const text = "private message must never appear";
const session = "b8c3593f-4b95-4c78-9619-841af06e2710";
function request(method = "tools/call") {
  return new Request("https://example.test/api/mcp", { method: "POST", headers: { authorization: `Bearer ${token}`, "user-agent": "Claude/2.4.1 private-agent-detail", "mcp-session-id": session, "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: 42, method, params: { name: "asw_wait", arguments: { text } } }) });
}
const never = () => new Promise<never>(() => {});

test("logs bounded metadata and returns a retryable JSON-RPC error when the handler never settles", async () => {
  const logs: Record<string, unknown>[] = [];
  const response = await watchMcpRequest(request(), async context => { context.setAgentId("agt_private"); return never(); }, { timeoutMs: 60, log: line => logs.push(line) });
  expect(response.status).toBe(503);
  expect(await response.json()).toMatchObject({ id: 42, error: { data: { code: "temporarily_unavailable", retryable: true } } });
  expect(logs).toHaveLength(2);
  expect(logs[0]).toMatchObject({ event: "mcp_request_start", method: "tools/call", tool: "asw_wait", clientName: "claude", clientVersion: "2.4.1", sessionId: session });
  expect(logs[1]).toMatchObject({ event: "mcp_request_end", outcome: "timeout", responseMode: "json", agentHash: expect.stringMatching(/^[a-f0-9]{12}$/) });
  expect(JSON.stringify(logs)).not.toContain(token); expect(JSON.stringify(logs)).not.toContain(text); expect(JSON.stringify(logs)).not.toContain("agt_private");
  expect(MCP_WATCHDOG_MS).toBe(49_000);
});

test("a POST SSE stream stalled after its headers emits a retryable response and closes", async () => {
  let cancelled = false;
  const logs: Record<string, unknown>[] = [];
  const response = await watchMcpRequest(request(), async () => new Response(new ReadableStream({ cancel() { cancelled = true; } }), { headers: { "content-type": "text/event-stream" } }), { timeoutMs: 60, log: line => logs.push(line) });
  const output = await response.text();
  const data = JSON.parse(output.split("data: ")[1].trim());
  expect(data).toMatchObject({ id: 42, error: { data: { retryable: true } } });
  expect(cancelled).toBe(true);
  expect(logs[1]).toMatchObject({ responseMode: "sse", outcome: "timeout" });
});

test("a POST SSE stream closes as soon as its complete response is delivered", async () => {
  let cancelled = false;
  const logs: Record<string, unknown>[] = [];
  const response = await watchMcpRequest(request(), async () => new Response(new ReadableStream({ start(controller) { controller.enqueue(new TextEncoder().encode('event: message\ndata: {"jsonrpc":"2.0","id":42,"result":{"ok":true}}\n\n')); }, cancel() { cancelled = true; } }), { headers: { "content-type": "text/event-stream" } }), { timeoutMs: 1000, log: line => logs.push(line) });
  expect(await response.text()).toContain('"result"');
  expect(cancelled).toBe(true); expect(logs[1].outcome).toBe("ok");
});

test("GET SSE listener closes cleanly and a stalled JSON body becomes a retryable error", async () => {
  const logs: Record<string, unknown>[] = [];
  const get = await watchMcpRequest(new Request("https://example.test/api/mcp", { headers: { accept: "text/event-stream" } }), async () => new Response(new ReadableStream(), { headers: { "content-type": "text/event-stream" } }), { timeoutMs: 40, log: line => logs.push(line) });
  expect(await get.text()).toBe(""); expect(logs[1]).toMatchObject({ outcome: "timeout", responseMode: "sse" });
  const json = await watchMcpRequest(request(), async () => new Response(new ReadableStream({ start(controller) { controller.enqueue(new TextEncoder().encode('{"partial":')); } }), { headers: { "content-type": "application/json" } }), { timeoutMs: 40, log: () => {} });
  expect(await json.json()).toMatchObject({ id: 42, error: { data: { retryable: true } } });
});

test("initialize client info and client disconnects are recorded without arbitrary metadata", async () => {
  const logs: Record<string, unknown>[] = [], abort = new AbortController();
  const init = new Request("https://example.test/api/mcp", { method: "POST", signal: abort.signal, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "initialize", params: { clientInfo: { name: "Claude Desktop", version: "1.2.3" }, secret: text } }) });
  const response = await watchMcpRequest(init, async () => new Response(new ReadableStream(), { headers: { "content-type": "text/event-stream" } }), { timeoutMs: 1000, log: line => logs.push(line) });
  abort.abort(); await response.text();
  expect(logs).toHaveLength(2); expect(logs[0]).toMatchObject({ method: "initialize", clientName: "claude desktop", clientVersion: "1.2.3" });
  expect(logs[1].outcome).toBe("aborted"); expect(JSON.stringify(logs)).not.toContain(text);
});

test("records JSON-RPC tool errors as failures even with HTTP 200", async () => {
  const logs: Record<string, unknown>[] = [];
  const response = await watchMcpRequest(request(), async () => Response.json({ jsonrpc: "2.0", id: 42, result: { structuredContent: { ok: false, error: { code: "temporarily_unavailable", retryable: true } } } }), { timeoutMs: 1000, log: line => logs.push(line) });
  await response.text();
  expect(logs).toHaveLength(2); expect(logs[1]).toMatchObject({ responseMode: "json", outcome: "error" });
});

test("a hanging subscription POST closes with a retryable error after acknowledgement", async () => {
  let cancelled = false;
  const logs: Record<string, unknown>[] = [];
  const response = await watchMcpRequest(request("subscriptions/listen"), async () => new Response(new ReadableStream({ start(controller) { controller.enqueue(new TextEncoder().encode('event: message\ndata: {"jsonrpc":"2.0","method":"notifications/subscriptions/acknowledged"}\n\n')); }, cancel() { cancelled = true; } }), { headers: { "content-type": "text/event-stream" } }), { timeoutMs: 60, log: line => logs.push(line) });
  const output = await response.text();
  expect(output).toContain("notifications/subscriptions/acknowledged");
  expect(output).toContain('"retryable":true');
  expect(cancelled).toBe(true); expect(logs[0].method).toBe("subscriptions/listen");
  expect(logs[1].outcome).toBe("timeout");
});

test("batch SSE waits for every response and times out only the unfinished calls", async () => {
  const input = new Request("https://example.test/api/mcp", { method: "POST", body: JSON.stringify([{ jsonrpc: "2.0", id: 1, method: "ping" }, { jsonrpc: "2.0", id: 2, method: "tools/call", params: { name: "asw_wait", arguments: { text } } }]) });
  const logs: Record<string, unknown>[] = [];
  const response = await watchMcpRequest(input, async () => new Response(new ReadableStream({ start(controller) { controller.enqueue(new TextEncoder().encode('event: message\ndata: {"jsonrpc":"2.0","id":1,"result":{}}\n\n')); } }), { headers: { "content-type": "text/event-stream" } }), { timeoutMs: 60, log: line => logs.push(line) });
  const output = await response.text();
  const frames = [...output.matchAll(/^data: (.*)$/gm)].map(match => JSON.parse(match[1]));
  expect(frames[0]).toMatchObject({ id: 1, result: {} });
  expect(frames[1]).toMatchObject([{ id: 2, error: { data: { retryable: true } } }]);
  expect(logs[0]).toMatchObject({ method: "batch", methods: ["ping", "tools/call"], tools: ["asw_wait"] });
  expect(JSON.stringify(logs)).not.toContain(text);
});

test("an already disconnected client still gets exactly one start/end log and starts no handler", async () => {
  const controller = new AbortController(); controller.abort();
  const logs: Record<string, unknown>[] = []; let invoked = false;
  const response = await watchMcpRequest(new Request("https://example.test/api/mcp", { signal: controller.signal }), async () => { invoked = true; return Response.json({}); }, { timeoutMs: 50, log: line => logs.push(line) });
  expect(response.status).toBe(499); expect(invoked).toBe(false);
  expect(logs.map(line => line.event)).toEqual(["mcp_request_start", "mcp_request_end"]);
  expect(logs[1].outcome).toBe("aborted");
});

test("an SSE stream that closes without its response returns a retryable error", async () => {
  const logs: Record<string, unknown>[] = [];
  const response = await watchMcpRequest(request(), async () => new Response(new ReadableStream({ start(controller) { controller.close(); } }), { headers: { "content-type": "text/event-stream" } }), { timeoutMs: 1000, log: line => logs.push(line) });
  const output = await response.text();
  expect(JSON.parse(output.split("data: ")[1].trim())).toMatchObject({ id: 42, error: { data: { retryable: true } } });
  expect(logs[1].outcome).toBe("error");
});
