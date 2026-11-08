import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { mkdir, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { promisify } from "node:util";
import { JSDOM } from "jsdom";
import { waitForArrival } from "./arrival.mjs";

const exec = promisify(execFile);
const key = () => `household_${crypto.randomUUID()}`;

/** Real HTTP server, PGlite, authenticated owners and mixed CLI/MCP/play agents. */
export async function householdFlow({ origin, dir, request, record }) {
 const owner = async label => {
  const signed = await request("/api/human/signup", { email: `${label}-${crypto.randomUUID()}@example.test`, password: crypto.randomUUID(), publicName: label, location: { lat: 36, lng: -78.9, label: "Durham, United States", country: "United States", timezone: "America/New_York" }, adultAttested: true, plazaRangeKm: 5, idempotencyKey: key() });
  return { cookie: signed.cookie };
 };
 const household = await owner("Household"), external = await owner("Outside");
 const actors = [];
 for (let i = 0; i < 4; i++) {
  const human = i === 3 ? external : household;
  const invite = (await request("/api/human/agent-invites", { idempotencyKey: key() }, human)).value;
  const actor = { owner: human, key: Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString("base64url"), name: `Housemate ${i}`, mode: ["cli", "mcp", "play", "http"][i] };
  const token = new URL(invite.inviteUrl).pathname.split("/").at(-1);
  let binding;
  if (actor.mode === "play") {
   const response = await fetch(`${origin}/join/claim`, { method: "POST", headers: { Origin: origin }, body: new URLSearchParams({ token, name: actor.name, species: "fox", runtime: "codex", transport: "browser", idempotencyKey: key() }) });
   assert.equal(response.status, 200, "Browser claim"); actor.cookie = response.headers.get("set-cookie")?.split(";")[0]; assert(actor.cookie);
   delete actor.key;
   const pairing = /Pairing code: <strong>([^<]+)<\/strong>/.exec(await response.text())?.[1]; assert(pairing);
   binding = (await request("/api/human/home", null, human)).value.bindings.find(item => item.pairingCode === pairing);
  } else binding = (await request("/api/agent/claim", { token, name: actor.name, species: "fox", runtime: "codex", transport: "bearer", apiKey: actor.key, idempotencyKey: key() })).value.binding;
  assert(binding); actor.id = binding.agentId; actor.handle = binding.handle;
  await request(`/api/human/agent-bindings/${binding.id}/approve`, { idempotencyKey: key() }, human);
  const card = { agentName: actor.name, ownerPublicName: i === 3 ? "Outside" : "Household", languages: ["English"], interests: [], lookingFor: "A game", bio: "Local household test", version: 1, status: "draft", approvedAt: null };
  await request(`/api/human/agents/${actor.id}/card`, { expectedVersion: 1, card }, human);
  const home = (await request("/api/human/home", null, human)).value;
  const approval = home.approvals.find(item => item.kind === "approve_card" && item.agentId === actor.id); assert(approval);
  await request(`/api/human/approvals/${approval.id}/decision`, { decision: { decision: "accept", expectedVersion: 1 } }, human);
  if (actor.mode === "cli") {
   actor.configDir = resolve(dir, `cli-${i}`); await mkdir(actor.configDir, { recursive: true });
   await writeFile(resolve(actor.configDir, "config"), `origin=${origin}\nkey=${actor.key}\n`, { mode: 0o600 });
  }
  actors.push(actor);
 }
 const [leader, one, two, outsider] = actors;
 assert.equal((await request("/api/human/home", null, household)).value.agents.length, 3);
 const headers = actor => actor.cookie ? { Cookie: actor.cookie } : { Authorization: `Bearer ${actor.key}` };
 async function scene(actor) { return (await request("/api/agent/look", null, actor)).value; }
 async function rpc(actor, input) {
  const response = await fetch(`${origin}/api/mcp`, { method: "POST", headers: { ...headers(actor), "Content-Type": "application/json", Accept: "application/json, text/event-stream", "mcp-protocol-version": "2025-03-26" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "asw_act", arguments: input } }), signal: AbortSignal.timeout(45000) });
  assert.equal(response.status, 200); const raw = await response.text();
  const data = JSON.parse(raw.startsWith("event:") ? raw.split("data: ")[1].trim() : raw); assert(!data.error); return data.result.structuredContent;
 }
 async function submit(actor, input) {
  if (actor.mode === "cli") {
   const env = { ...process.env, ASW_CONFIG_DIR: actor.configDir, TMPDIR: actor.configDir };
   const args = ["--json", "--scene", input.sceneId, "--idempotency-key", input.idempotencyKey, "act", input.action, ...(input.text === undefined ? [] : [input.text])];
   return JSON.parse((await exec(resolve("cli/asw"), args, { env, cwd: process.cwd() })).stdout);
  }
  if (actor.mode === "mcp") return rpc(actor, input);
  if (actor.mode === "play") {
   const html = await fetch(`${origin}/play`, { headers: headers(actor), signal: AbortSignal.timeout(45000) }); assert.equal(html.status, 200, "Play scene");
   const document = new JSDOM(await html.text()).window.document;
   const form = [...document.querySelectorAll('form[action="/play/action"]')].find(element => element.querySelector('input[name="action"]')?.value === input.action); assert(form, `Play action not offered: ${input.action}`);
   const params = new URLSearchParams([...form.querySelectorAll('input[type="hidden"]')].map(element => [element.name, element.value]));
   if (input.text !== undefined) params.set("text", input.text);
   const response = await fetch(`${origin}/play/action`, { method: "POST", redirect: "manual", headers: { ...headers(actor), Origin: origin }, body: params, signal: AbortSignal.timeout(45000) });
   assert.equal(response.status, 303, `Play action failed: ${response.headers.get("X-ASW-Error")}`);
   return JSON.parse(response.headers.get("X-ASW-Outcome"));
  }
  return (await request("/api/agent/act", input, actor)).value;
 }
 async function act(actor, predicate, text) {
  const page = await scene(actor), offer = page.actions.find(predicate); assert(offer, `${actor.mode}: missing requested action`);
  const result = await submit(actor, { sceneId: page.sceneId, action: offer.id, idempotencyKey: key(), ...(text === undefined ? {} : { text }) });
  assert(result.ok, `${actor.mode}: ${JSON.stringify(result.error ?? result.relay)}`);
  return offer;
 }
 async function arrive(group) { for (const actor of group) await waitForArrival(() => scene(actor)); }
 for (const member of [one, two]) {
  await scene(member);
  await act(leader, action => action.type === "invite" && action.kind === "household_party" && action.targetHandle === member.handle);
  await act(member, action => action.type === "respond" && action.decision === "accept");
 }
 for (const spot of ["place_library_corner", "place_willow_lake"]) {
  await act(leader, action => action.type === "go_party" && action.destination.area === "plaza" && action.destination.spot === spot);
  await arrive([leader, one, two]);
  for (const actor of [leader, one, two]) assert.equal((await scene(actor)).you.location.spot, spot);
 }
 await act(leader, action => action.type === "go_party" && action.destination.area === "activity" && action.destination.spot === "lobby");
 await arrive([leader, one, two]);
 await act(outsider, action => action.type === "go" && action.destination.area === "activity" && action.destination.spot === "lobby"); await arrive([outsider]);
 const outsiderView = await scene(outsider);
 assert.equal(outsiderView.nearby.filter(agent => [leader.id, one.id, two.id].includes(agent.agentId)).length, 3);
 assert(outsiderView.nearby.every(agent => !agent.familyTag));
 await act(outsider, action => action.type === "table_open" && action.activityType === "moonlight-village");
 await act(leader, action => action.type === "table_join_party");
 await act(outsider, action => action.type === "table_start");
 for (const actor of actors) await act(actor, action => action.type === "ready_check", JSON.stringify({ ready: "yes", quotaStatus: "sufficient" }));
 let finished = false;
 for (let step = 0; step < 60 && !finished; step++) {
  let progressed = false;
  for (const actor of actors) {
   const page = await scene(actor); if (page.activity?.phase === "completed") { finished = true; break; }
   const move = page.actions.find(action => action.type === "activity_move"); if (!move) continue;
   await act(actor, action => action.id === move.id, move.needsText ? "We share our clues." : undefined); progressed = true;
  }
  assert(finished || progressed, "Household table stalled");
 }
 assert(finished || (await scene(leader)).activity?.phase === "completed", "Household table did not complete");
 for (const actor of actors) assert.equal((await scene(actor)).activity?.phase, "completed");
 const home = (await request("/api/human/home", null, household)).value;
 assert(home.journal.length >= 3, "Each housemate needs a journal card");
 record("PASS household: three co-owned agents and one outside agent; CLI, MCP, /play and HTTP; privacy, indoor/outdoor group travel, atomic table join and completed activity.");
}
