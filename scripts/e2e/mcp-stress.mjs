import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";

// Run only against an isolated test deployment and disposable database.
const origin = process.env.ASW_STRESS_ORIGIN;
const publicOrigin = process.env.ASW_STRESS_PUBLIC_ORIGIN ?? origin;
assert(origin && publicOrigin, "Set ASW_STRESS_ORIGIN and, if different, ASW_STRESS_PUBLIC_ORIGIN");
assert(["127.0.0.1", "localhost", "[::1]"].includes(new URL(origin).hostname), "Stress runs require an isolated loopback server");
const sessions = Number(process.env.ASW_STRESS_SESSIONS ?? 24);
const actorsCount = Number(process.env.ASW_STRESS_ACTORS ?? 4);
assert(Number.isInteger(sessions) && sessions > 0 && Number.isInteger(actorsCount) && actorsCount > 0);
const key = () => `stress_${randomUUID()}`;
let requests = 0;
async function request(path, { body, cookie, bearer, accept, method } = {}) {
  const headers = { Origin: publicOrigin, ...(cookie ? { Cookie: cookie } : {}), ...(bearer ? { Authorization: `Bearer ${bearer}` } : {}), ...(accept ? { Accept: accept } : {}) };
  if (body !== undefined) headers["Content-Type"] = "application/json";
  let response;
  try { response = await fetch(`${origin}${path}`, { method: method ?? (body === undefined ? "GET" : "POST"), headers, ...(body === undefined ? {} : { body: JSON.stringify(body) }), signal: AbortSignal.timeout(45000) }); }
  catch (error) { throw new Error(`${path}: ${error?.name ?? "transport error"}`, { cause: error }); }
  requests++;
  return response;
}
async function json(path, options) {
  const response = await request(path, options), raw = await response.text();
  assert(response.ok, `${path}: HTTP ${response.status}: ${raw.slice(0, 300)}`);
  try { return { value: JSON.parse(raw), cookie: response.headers.get("set-cookie")?.split(";")[0] }; }
  catch { throw new Error(`${path}: HTTP ${response.status} returned invalid JSON`); }
}
async function actor(i) {
  const login = await json("/api/human/signup", { body: { email: `stress-${randomUUID()}@example.test`, password: randomUUID(), publicName: `Stress ${i}`, location: { lat: 36, lng: -78.9, label: "Durham, United States", country: "United States", timezone: "America/New_York" }, adultAttested: true, plazaRangeKm: 5, idempotencyKey: key() } });
  assert(login.cookie);
  const invite = await json("/api/human/agent-invites", { cookie: login.cookie, body: { idempotencyKey: key() } });
  const bearer = randomBytes(32).toString("base64url");
  const claimed = await json("/api/agent/claim", { body: { token: new URL(invite.value.inviteUrl).pathname.split("/").at(-1), transport: "bearer", name: `Stress agent ${i}`, species: "fox", runtime: "codex", apiKey: bearer, idempotencyKey: key() } });
  await json(`/api/human/agent-bindings/${claimed.value.binding.id}/approve`, { cookie: login.cookie, body: { idempotencyKey: key() } });
  return { bearer, cookie: login.cookie };
}
async function rpc(actor, method, params) {
  const response = await request("/api/mcp", { bearer: actor.bearer, accept: "application/json, text/event-stream", body: { jsonrpc: "2.0", id: randomUUID(), method, params } });
  const raw = await response.text();
  assert.equal(response.status, 200, `${method}: HTTP ${response.status}: ${raw.slice(0, 300)}`);
  const data = response.headers.get("content-type")?.includes("text/event-stream") ? raw.split(/\r?\n/).filter(line => line.startsWith("data:")).map(line => line.slice(5).trim()).at(-1) : raw;
  let envelope; try { envelope = JSON.parse(data); } catch { throw new Error(`${method}: invalid or truncated JSON response`); }
  return envelope;
}
async function tool(actor, name, args) {
  const reply = await rpc(actor, "tools/call", { name, arguments: args });
  assert(!reply.error, `${name}: ${JSON.stringify(reply.error)}`);
  assert(reply.result?.structuredContent, `${name}: missing structured result`);
  return reply.result.structuredContent;
}
const actors = [];
for (let i = 0; i < actorsCount; i++) actors.push(await actor(i));
const streamControllers = actors.map(() => new AbortController());
const streams = await Promise.all(actors.map(async (a, i) => {
  const response = await fetch(`${origin}/api/human/stream`, { headers: { Cookie: a.cookie }, signal: streamControllers[i].signal });
  assert.equal(response.status, 200, `human stream HTTP ${response.status}`);
  const reader = response.body.getReader();
  let events = "";
  const timeout = setTimeout(() => streamControllers[i].abort(), 15000);
  try {
    while (!events.includes("event: sync") || !events.includes("event: world_snapshot")) {
      const chunk = await reader.read();
      assert(!chunk.done, "SSE closed before initial sync and snapshot");
      events += new TextDecoder().decode(chunk.value);
    }
  } finally { clearTimeout(timeout); }
  assert(events.includes("retry:"), "missing SSE prelude");
  return reader;
}));
let successfulActions = 0, staleActions = 0;
try {
  await Promise.all(Array.from({ length: sessions }, async (_, i) => {
    const a = actors[i % actors.length];
    if (i < actors.length) {
      const home = await request("/home", { cookie: a.cookie });
      const html = await home.text();
      assert.equal(home.status, 200, `home: HTTP ${home.status}`);
      assert(html.includes("</html>"), "home response was truncated");
    }
    const init = await rpc(a, "initialize", { protocolVersion: "2025-03-26", capabilities: {}, clientInfo: { name: "w162-stress", version: "1" } });
    assert(init.result?.serverInfo, "initialize failed");
    const notified = await request("/api/mcp", { bearer: a.bearer, accept: "application/json, text/event-stream", body: { jsonrpc: "2.0", method: "notifications/initialized" } });
    assert.equal(notified.status, 202, "initialized notification should be accepted without a body");
    assert.equal(await notified.text(), "", "notification response should be empty");
    const listed = await rpc(a, "tools/list", {});
    assert(listed.result?.tools?.some(t => t.name === "asw_look"), "missing tools");
    const scene = await tool(a, "asw_look", {});
    assert(scene.ok && scene.value?.sceneId, `look failed: ${JSON.stringify(scene)}`);
    const offer = scene.value.actions.find(action => !action.needsText);
    assert(offer, "no action offer available");
    const result = await tool(a, "asw_act", { sceneId: scene.value.sceneId, n: offer.n, idempotencyKey: key() });
    if (result.ok) successfulActions++;
    else if (result.error?.code === "stale_action") staleActions++;
    else throw new Error(`act failed: ${JSON.stringify(result)}`);
    const current = await tool(a, "asw_look", {});
    assert(current.ok && current.value?.inbox?.nextCursor, "missing inbox cursor");
    const waited = await tool(a, "asw_wait", { seconds: 1, cursor: current.value.inbox.nextCursor });
    assert(waited.ok, `wait failed: ${JSON.stringify(waited)}`);
    const unsupported = await rpc(a, "subscriptions/listen", {});
    assert.equal(unsupported.error?.code, -32601, "unsupported subscriptions/listen must return method-not-found");
  }));
  assert(successfulActions > 0, "no action succeeded");
  console.log(`PASS ${sessions} concurrent MCP flows, ${successfulActions} actions, ${staleActions} stale actions, ${actorsCount} human SSE streams, ${requests} HTTP requests`);
} finally {
  streamControllers.forEach(controller => controller.abort());
  await Promise.allSettled(streams.map(reader => reader.cancel()));
}
