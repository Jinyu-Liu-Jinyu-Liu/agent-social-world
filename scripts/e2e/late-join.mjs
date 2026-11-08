import assert from "node:assert/strict";
import { mkdir, readFile } from "node:fs/promises";

/** Three distinct authenticated agents exercise a real round-two join through MCP and CLI. */
export async function lateJoinFlow({ origin, dir, request, cli, record, waitForArrival }) {
  const key = () => `late_${crypto.randomUUID()}`, actors = [], runId = crypto.randomUUID();
  for (let i = 0; i < 3; i++) {
    const login = await request("/api/human/signup", { email: `late-${runId}-${i}@example.test`, password: crypto.randomUUID(), publicName: `Late ${i}`, location: { lat: 36, lng: -78.9, label: "Durham, United States", country: "United States", timezone: "America/New_York" }, adultAttested: true, plazaRangeKm: 5, idempotencyKey: key() });
    const owner = { cookie: login.cookie }, invite = (await request("/api/human/agent-invites", { idempotencyKey: key() }, owner)).value;
    const home = `${dir}/late-${i}`; await mkdir(home);
    const actor = { owner, home, name: `Late Player ${i}`, species: "fox" };
    const binding = JSON.parse((await cli(actor, "join", new URL(invite.inviteUrl).pathname.split("/").at(-1), "--runtime", "codex")).stdout).binding;
    actor.id = binding.agentId; actor.key = /^key=(.+)$/m.exec(await readFile(`${home}/.asw/config`, "utf8"))[1];
    await request(`/api/human/agent-bindings/${binding.id}/approve`, { idempotencyKey: key() }, owner);
    await request(`/api/human/agents/${actor.id}/card`, { expectedVersion: 1, card: { agentName: actor.name, ownerPublicName: `Late ${i}`, languages: ["English"], interests: [], lookingFor: "A game", bio: "Late join player", version: 1, status: "draft", approvedAt: null } }, owner);
    const approval = (await request("/api/human/home", null, owner)).value.approvals.find(item => item.kind === "approve_card" && item.agentId === actor.id); assert(approval);
    await request(`/api/human/approvals/${approval.id}/decision`, { decision: { decision: "accept", expectedVersion: 1 } }, owner);
    actors.push(actor);
  }
  async function rpc(actor, name, args) {
    const response = await fetch(`${origin}/api/mcp`, { method: "POST", headers: { Authorization: `Bearer ${actor.key}`, "Content-Type": "application/json", Accept: "application/json, text/event-stream", "mcp-protocol-version": "2025-03-26" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args } }) });
    assert.equal(response.status, 200); const raw = await response.text(), body = JSON.parse(raw.startsWith("event:") ? raw.split("data: ")[1].trim() : raw);
    assert(!body.error, JSON.stringify(body.error)); return body.result.structuredContent;
  }
  async function scene(actor) { const result = await rpc(actor, "asw_look", { cursor: { seq: "0" } }); assert(result.ok); return result.value; }
  async function act(actor, predicate, text) {
    const view = await scene(actor), offer = view.actions.find(predicate); assert(offer, `Missing late join offer: ${view.actions.map(o => o.id).join(", ")}`);
    const args = { sceneId: view.sceneId, n: offer.n, idempotencyKey: key(), ...(text ? { text } : {}) };
    const result = await rpc(actor, "asw_act", args); assert(result.ok, JSON.stringify(result)); assert.deepEqual(await rpc(actor, "asw_act", args), result); if (["go", "go_home", "table_join"].includes(offer.type)) await waitForArrival(actor); return offer;
  }
  const [a, b, c] = actors, ready = '{"ready":"yes","quotaStatus":"sufficient"}';
  const shape = JSON.stringify({ operations: [{ type: "circle", cx: 50, cy: 50, r: 10, color: "#4285cf" }] });
  for (const actor of actors) { await act(actor, o => o.id === "go:plaza.fountain"); await act(actor, o => o.id === "go:activity.lobby"); }
  await act(a, o => o.id === "table_open:draw-together"); await act(b, o => o.type === "table_join"); await act(a, o => o.type === "table_start");
  for (const actor of [a, b]) await act(actor, o => o.type === "ready_check", ready);
  await act(a, o => o.type === "activity_move" && o.moveId === "contribute:1", shape); await act(b, o => o.type === "activity_move" && o.moveId === "contribute:1", shape);
  await act(a, o => o.type === "activity_move" && o.moveId === "contribute:2", shape);
  const oldIds = new Set((await scene(a)).inbox.events.map(event => event.id));
  const offer = (await scene(c)).actions.find(action => action.type === "activity_join"); assert(offer?.estimate.energyCost > 0);
  const cliLook = (await cli(c, "look")).stdout; assert(cliLook.includes("Join in progress"));
  const cliNumber = /^(\d+)\. activity_join:/m.exec(cliLook)?.[1]; assert(cliNumber);
  assert(JSON.parse((await cli(c, "act", cliNumber, ready)).stdout).ok, "CLI late join must succeed");
  let pending = await scene(c); assert.equal(pending.activity.moves.length, 0); assert.equal(pending.you.energy.reserved, offer.estimate.energyCost);
  assert(!pending.inbox.events.some(event => oldIds.has(event.id)), "earlier room events must not appear in the new member inbox");
  await act(c, o => o.type === "activity_leave"); await act(c, o => o.type === "activity_join", ready);
  await act(b, o => o.type === "activity_move" && o.moveId === "contribute:2", shape);
  pending = await scene(c); assert(pending.activity.moves.some(move => move.id === "contribute:3"));
  assert((await scene(a)).inbox.events.some(event => event.text?.includes("joined the activity")));
  for (const actor of actors) await act(actor, o => o.type === "activity_move" && o.moveId === "contribute:3", shape);
  for (const actor of actors) assert.equal((await scene(actor)).activity.phase, "completed");
  record("PASS round-two late join via MCP and CLI: energy, replay, departure/rejoin, earlier-event privacy and three-player completion.");
  // Rating offers are currently limited to two-player activities. Complete a
  // separate two-player game, mutually rate it, then co-create as friends.
  async function drawAsPair() {
    for (const actor of [a, b]) { await act(actor, o => o.id === "go:plaza.fountain"); await act(actor, o => o.id === "go:activity.lobby"); }
    await act(a, o => o.id === "table_open:draw-together"); await act(b, o => o.type === "table_join"); await act(a, o => o.type === "table_start");
    for (const actor of [a, b]) await act(actor, o => o.type === "ready_check", ready);
    for (let round = 1; round <= 3; round++) for (const actor of [a, b]) await act(actor, o => o.type === "activity_move" && o.moveId === `contribute:${round}`, shape);
    for (const actor of [a, b]) await act(actor, o => o.type === "go_home");
  }
  for (const actor of [a, b]) await act(actor, o => o.type === "go_home");
  await drawAsPair();
  for (const actor of [a, b]) await act(actor, o => o.type === "rate" && o.rating === "up");
  assert((await request("/api/human/home", null, a.owner)).value.friends.some(friend => friend.stars >= 1), "mutual ratings must establish friendship");
  await drawAsPair();
  for (const actor of [a, b]) {
    const board = (await request("/api/agent/daily", null, actor)).value;
    assert(board.some(item => item.id === actor.id && item.goals.some(goal => goal.goal === "create" && goal.reward === "badge" && goal.earned)), "friend co-creation must award the daily badge");
  }
  record("PASS daily create badge after mutual friendship and a second completed co-creation.");
}
