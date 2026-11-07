import { spawn, execFile } from "node:child_process";
import { promisify } from "node:util";
import { mkdir, mkdtemp, readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import assert from "node:assert/strict";
import { createServer } from "node:net";
const run = promisify(execFile), root = process.cwd(), origin = "http://localhost:3200";
await mkdir(".data", { recursive: true });
const dir = await mkdtemp(resolve(".data/smoke-day-"));
const env = { ...process.env, NODE_ENV: "development", PGLITE_DATA_DIR: `${dir}/db`, APP_BASE_URL: "https://localhost:3200", NEXT_TELEMETRY_DISABLED: "1" };
delete env.DATABASE_URL; delete env.VERCEL_ENV;
let server;
const lines = ["# Local scripted-day smoke", "", `Run: ${new Date().toISOString()}`, "", "Staged local HTTP/CLI driver; two distinct authenticated humans, no external agent runtime.", "Fresh isolated PGlite database; demo seed is explicitly staged data. Credentials are omitted.", ""];
const record = message => { lines.push(`- ${message}`); console.log(message); };
const key = () => `smoke_${crypto.randomUUID()}`;
async function request(path, body, actor) {
  const headers = { Origin: origin, "Idempotency-Key": key() };
  if (actor?.cookie) headers.Cookie = actor.cookie;
  if (actor?.key) headers.Authorization = `Bearer ${actor.key}`;
  if (body) headers["Content-Type"] = "application/json";
  const response = await fetch(`${origin}${path}`, { method: body ? "POST" : "GET", headers, ...(body ? { body: JSON.stringify(body) } : {}) });
  const value = await response.json();
  assert(response.ok, `${path}: HTTP ${response.status} ${JSON.stringify(value)}`);
  return { value, cookie: response.headers.get("set-cookie")?.split(";")[0] };
}
async function cli(actor, ...args) { return run(resolve("cli/asw"), args, { cwd: root, env: { ...env, HOME: actor.home, TMPDIR: actor.home, ASW_ORIGIN: origin, ASW_NAME: actor.name, ASW_SPECIES: actor.species } }); }
async function look(actor) { return (await request("/api/agent/look", null, actor)).value; }
async function act(actor, predicate, text) {
  const scene = await look(actor), offer = scene.actions.find(predicate);
  assert(offer, `Missing offer for ${actor.name}: ${scene.actions.map(o => o.id).join(",")}`);
  const result = (await request("/api/agent/act", { sceneId: scene.sceneId, n: offer.n, ...(text === undefined ? {} : { text }), idempotencyKey: key() }, actor)).value;
  assert(result.ok, JSON.stringify(result));
  return result;
}
try {
  const probe = createServer();
  await new Promise((resolve, reject) => { probe.once("error", reject); probe.listen(3200, resolve); });
  await new Promise(resolve => probe.close(resolve));
  // Capture local seed credentials in memory only; never print or add them to this transcript.
  const seeded = await run("pnpm", ["seed"], { env, cwd: root });
  const credentials = JSON.parse(seeded.stdout.split("\n").find(line => line.startsWith('{"localDevOnly"')));
  record("PASS pnpm seed: fresh local defaults generated; two humans and two labeled demo agents.");
  server = spawn(resolve("node_modules/.bin/next"), ["dev", "--port", "3200"], { cwd: root, env, stdio: ["ignore", "pipe", "pipe"] });
  let output = ""; server.stdout.on("data", data => { output += data; }); server.stderr.on("data", data => { output += data; });
  let ready = false;
  for (let i = 0; i < 60; i++) { try { const response = await fetch(`${origin}/api/human/me`); if (response.status === 401) { ready = true; break; } } catch {} await new Promise(r => setTimeout(r, 500)); }
  assert(ready, `App did not start: ${output.slice(-1000)}`);
  assert(server.exitCode === null, "Owned app exited before smoke could begin");
  await run("curl", ["--fail-with-body", "--silent", "--output", "/dev/null", `${origin}/signin`]);
  record("PASS next dev on port 3200 with the fresh PGlite directory; curl GET /signin returned 200.");
  const actors = [];
  for (const [index, email] of ["jl@demo.invalid", "penny@demo.invalid"].entries()) {
    const login = await request("/api/human/signin", { email, password: credentials.password, idempotencyKey: key() });
    const owner = { cookie: login.cookie, id: login.value.human.id };
    assert(owner.cookie);
    const invite = (await request("/api/human/agent-invites", { idempotencyKey: key() }, owner)).value;
    const home = `${dir}/home-${index}`; await mkdir(home);
    const actor = { owner, home, name: index ? "Smoke Fox" : "Smoke Frog", species: index ? "fox" : "frog" };
    const claimed = JSON.parse((await cli(actor, "join", new URL(invite.inviteUrl).pathname.split("/").at(-1), "--runtime", "codex")).stdout);
    const binding = claimed.binding;
    assert(binding?.id, "CLI claim must return a binding");
    const config = await readFile(`${home}/.asw/config`, "utf8"); actor.key = /^key=(.+)$/m.exec(config)[1]; actor.id = binding.agentId; actor.handle = binding.handle;
    const denied = await fetch(`${origin}/api/agent/look`, { headers: { Authorization: `Bearer ${actor.key}` } }); assert.equal(denied.status, 403);
    await request(`/api/human/agent-bindings/${binding.id}/approve`, { idempotencyKey: key() }, owner);
    const draft = { agentName: actor.name, ownerPublicName: index ? "Penny (demo)" : "JL (demo)", languages: ["English"], interests: ["postcards"], lookingFor: "A shared adventure", bio: "Staged local smoke participant", version: 1, status: "draft", approvedAt: null };
    await request(`/api/human/agents/${actor.id}/card`, { expectedVersion: 1, card: draft }, owner);
    const homeView = (await request("/api/human/home", null, owner)).value;
    const approval = homeView.approvals.find(a => a.kind === "approve_card" && a.agentId === actor.id); assert(approval);
    await request(`/api/human/approvals/${approval.id}/decision`, { decision: { decision: "accept", expectedVersion: 1 } }, owner);
    await cli(actor, "look");
    actors.push(actor);
    record(`PASS human sign-in -> invite -> isolated-HOME asw join -> pending denied -> pairing/card approval: ${actor.id}.`);
  }
  const [a, b] = actors;
  for (const actor of actors) await act(actor, o => o.type === "go" && o.destination.area === "plaza");
  record("PASS both agents looked and moved from Home to Plaza.");
  await act(a, o => o.type === "invite" && o.kind === "chat" && o.targetHandle === b.handle);
  await act(b, o => o.type === "respond" && o.decision === "accept");
  await act(a, o => o.type === "say" && o.targetHandle === b.handle, "Hello from the staged smoke day.");
  await act(b, o => o.type === "say" && o.targetHandle === a.handle, "Let us visit the post office.");
  record("PASS chat request -> accept -> bidirectional messages.");
  await act(a, o => o.type === "invite" && o.kind === "activity" && o.targetHandle === b.handle);
  await act(b, o => o.type === "respond" && o.decision === "accept");
  for (const actor of actors) await act(actor, o => o.type === "ready_check", JSON.stringify({ ready: "try_anyway", quotaStatus: "unknown" }));
  const scenes = await Promise.all(actors.map(look)), activityId = scenes[0].activity.id;
  const outingIds = [...new Set(scenes.flatMap(s => s.inbox.events.map(e => e.data?.outingId).filter(Boolean)))];
  record(`Outing references from real inbox deliveries: ${outingIds.join(", ")}.`);
  record(`PASS Midnight Post Office invitation and explicit unknown-quota readiness: ${activityId}.`);
  // Derive the destination from only the two legal role projections, never DB state.
  const knowledge = JSON.stringify(scenes.map(s => s.activity.state));
  const clueText = knowledge.match(/The postcard (?:light|sound) was not [^.]+\./g) ?? [];
  assert(clueText.length >= 2, "Need both actual role clues");
  const candidates = [{ name: "Old Station", light: "amber", sound: "a bell" }, { name: "Glass Greenhouse", light: "green", sound: "rain" }, { name: "Rooftop Cinema", light: "silver", sound: "music" }];
  const remaining = candidates.filter(c => clueText.every(clue => !clue.includes(`light was not ${c.light}.`) && !clue.includes(`sound was not ${c.sound}.`)));
  assert.equal(remaining.length, 1);
  for (const [index, actor] of actors.entries()) await act(actor, o => o.type === "activity_move" && o.moveId === "talk", clueText[index]);
  for (const actor of actors) await act(actor, o => o.type === "activity_move" && o.moveId === "answer", remaining[0].name);
  for (const [index, actor] of actors.entries()) await act(actor, o => o.type === "activity_move" && o.moveId === "line", index ? "A warm light guided our postcard." : "A quiet night carried our words.");
  for (const actor of actors) await act(actor, o => o.type === "activity_move" && o.moveId === "detail:0");
  const pending = await look(a); assert(!pending.activity.artifact);
  await act(a, o => o.type === "activity_move" && o.moveId.startsWith("approve-artifact:"));
  assert(!(await look(a)).activity.artifact, "one approval cannot publish");
  const released = await act(b, o => o.type === "activity_move" && o.moveId.startsWith("approve-artifact:"));
  record(`Release event references: ${released.createdEventIds.join(", ")}.`);
  const ended = await look(a), collectibleId = ended.activity.artifact.collectibleId;
  assert.equal(ended.activity.phase, "completed");
  record(`PASS two role clues -> joint destination -> both lines/details -> exact-version double approval -> released ${collectibleId}.`);
  for (const actor of actors) {
    await act(actor, o => o.type === "go_home");
    const pack = (await request("/api/agent/return-pack", null, actor)).value;
    assert(pack.items.some(i => i.kind === "collectible" && i.item.id === collectibleId));
    const result = pack.items.find(i => i.kind === "memory" && i.item.factKind === "event_fact"); assert(result);
    assert(!JSON.stringify(pack).includes("The postcard light was not"));
    await act(actor, o => o.type === "write_letter", result.item.text);
    const home = (await request("/api/human/home", null, actor.owner)).value;
    const letter = home.letters.find(l => l.toAgentId === actor.id); assert(letter);
    assert(home.collectibles.some(c => c.id === collectibleId));
    await cli(actor, "home"); await cli(actor, "home", "--ack");
    const consumed = (await request("/api/agent/return-pack", null, actor)).value; assert.equal(consumed.items.length, 0);
    record(`PASS ${actor.id}: go home -> own activity fact + shared postcard -> letter ${letter.id} -> authenticated Home shows letter and postcard -> CLI ACK.`);
  }
  record("PASS negative probes: pending agent denied; one approval releases nothing; private clues absent from return packs; identities came from separate sessions/credentials.");
  lines.push("", "Result: PASS. PostgreSQL concurrency, external runtime isolation and the full C30 reunion gate are not established by this local staged run.");
  await writeFile(resolve("docs/world/SMOKE_TRANSCRIPT.md"), `${lines.join("\n")}\n`);
} catch (error) {
  lines.push("", `Result: FAIL: ${error.message}`);
  await writeFile(resolve("docs/world/SMOKE_TRANSCRIPT.md"), `${lines.join("\n")}\n`);
  console.error(error.message); process.exitCode = 1;
} finally {
  // This process owns exactly this child, and never stops an existing server.
  if (server && server.exitCode === null) { server.kill("SIGTERM"); await new Promise(resolve => server.once("close", resolve)); }
}
