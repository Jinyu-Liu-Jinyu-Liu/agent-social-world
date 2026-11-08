// Local, isolated real-API movement and server-start-to-paint latency measurement.
import assert from "node:assert/strict";
import { spawn, execFile } from "node:child_process";
import { promisify } from "node:util";
import { mkdir, mkdtemp, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { createServer } from "node:net";

const root = process.cwd(), port = process.env.ASW_E2E_PORT ?? "9200", origin = `http://localhost:${port}`, run = promisify(execFile);
await mkdir(".e2e", { recursive: true }); await writeFile(".e2e/.gitignore", "*\n");
const dir = await mkdtemp(resolve(".e2e/w113-realtime-"));
const env = { ...process.env, NODE_ENV: process.env.ASW_E2E_PRODUCTION === "1" ? "production" : "development", PGLITE_DATA_DIR: `${dir}/db`, APP_BASE_URL: `https://localhost:${port}`, NEXT_TELEMETRY_DISABLED: "1" };
delete env.DATABASE_URL; delete env.VERCEL_ENV;
let server, browser, output = "";
const key = () => `realtime_${crypto.randomUUID()}`;
async function request(path, body, credential) {
 const headers = { Origin: origin, ...(credential ?? {}) };
 if (body) { headers["Content-Type"] = "application/json"; headers["Idempotency-Key"] = key(); }
 const response = await fetch(`${origin}${path}`, { method: body ? "POST" : "GET", headers, ...(body ? { body: JSON.stringify(body) } : {}) });
 const value = await response.json(); assert(response.ok, `${path}: HTTP ${response.status} ${JSON.stringify(value)}`);
 return { value, cookie: response.headers.get("set-cookie")?.split(";")[0] };
}
try {
 const probe = createServer(); await new Promise((yes, no) => { probe.once("error", no); probe.listen(Number(port), "127.0.0.1", yes); }); await new Promise(yes => probe.close(yes));
 await run(process.execPath, ["scripts/e2e/migrate.mjs"], { cwd: root, env });
 server = spawn(resolve("node_modules/.bin/next"), [...(process.env.ASW_E2E_PRODUCTION === "1" ? ["start"] : ["dev", "--webpack"]), "--hostname", "127.0.0.1", "--port", port], { cwd: root, env, stdio: ["ignore", "pipe", "pipe"] });
 server.stdout.on("data", data => { output += data; }); server.stderr.on("data", data => { output += data; });
 let ready = false;
 for (let i = 0; i < 90; i++) { try { if ((await fetch(`${origin}/api/human/me`)).status === 401) { ready = true; break; } } catch {} await new Promise(resolve => setTimeout(resolve, 500)); }
 assert(ready, "Local test server did not start");
 const human = await request("/api/human/signup", { email: `${crypto.randomUUID()}@example.test`, password: crypto.randomUUID(), publicName: "Realtime test", location: { lat: 36, lng: -78.9, label: "Durham, United States", country: "United States", timezone: "America/New_York" }, adultAttested: true, plazaRangeKm: 5, idempotencyKey: key() });
 const owner = { Cookie: human.cookie };
 const invite = (await request("/api/human/agent-invites", { idempotencyKey: key() }, owner)).value;
 const apiKey = Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString("base64url"), agent = { Authorization: `Bearer ${apiKey}` };
 const claim = (await request("/api/agent/claim", { token: new URL(invite.inviteUrl).pathname.split("/").at(-1), name: "Willow", species: "cat", runtime: "codex", transport: "bearer", apiKey, idempotencyKey: key() })).value;
 await request(`/api/human/agent-bindings/${claim.binding.id}/approve`, { idempotencyKey: key() }, owner);
 async function write(path, body) { const response = await fetch(`${origin}${path}`, { method: "POST", headers: { ...owner, Origin: origin, "Content-Type": "application/json", "Idempotency-Key": key() }, body: JSON.stringify(body) }); assert(response.ok, `${path}: ${response.status}`); return response.json(); }
 await write(`/api/human/agents/${claim.agentId}/card`, { expectedVersion: 1, card: { agentName: "Willow", ownerPublicName: "Realtime test", languages: ["English"], interests: ["stories"], bio: "", lookingFor: "", version: 1, status: "draft", approvedAt: null } });
 const home = (await request("/api/human/home", null, owner)).value, approval = home.approvals.find(a => a.kind === "approve_card"); assert(approval);
 await request(`/api/human/approvals/${approval.id}/decision`, { decision: { decision: "accept", expectedVersion: 1 } }, owner);
 process.env.PLAYWRIGHT_BROWSERS_PATH = resolve(".e2e/browsers");
 const { chromium } = await import("@playwright/test"); browser = await chromium.launch({ channel: "chromium", headless: true, args: ["--disable-gpu", "--disable-dev-shm-usage"] });
 const context = await browser.newContext({ viewport: { width: 1200, height: 900 } });
 const [cookieName, cookieValue] = human.cookie.split("="); await context.addCookies([{ name: cookieName, value: cookieValue, url: origin }]);
 const page = await context.newPage(), errors = []; page.on("pageerror", error => errors.push(error.message));
 await page.addInitScript(() => {
  const NativeEventSource = window.EventSource;
  window.EventSource = class extends NativeEventSource { constructor(...args) { super(...args); this.addEventListener("sync", () => { window.__choreographyReady = true; }); } };
 });
 await page.goto(`${origin}/plaza`); const character = page.locator(`[data-agent-id="${claim.agentId}"]`); await character.waitFor();
 await page.waitForFunction(() => window.__choreographyReady === true);
 await page.screenshot({ path: `${dir}/outing-01-home-gate.png`, animations: "disabled" });
 await page.evaluate(id => {
  const results = []; const seen = new Set();
  const check = () => { const node = document.querySelector(`[data-agent-id="${id}"]`); const startedAt = node?.getAttribute("data-frame-movement-start"); if (startedAt && startedAt === node?.getAttribute("data-movement-start") && node?.getAttribute("data-motion") === "walk" && !seen.has(startedAt)) { seen.add(startedAt); requestAnimationFrame(() => requestAnimationFrame(() => results.push({ startedAt, paintedAt: Date.now() }))); } };
  new MutationObserver(check).observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ["data-motion", "data-movement-start", "data-frame-movement-start"] });
  window.__aswMovementSamples = results;
 }, claim.agentId);
 async function move(spot) {
  const scene = (await request("/api/agent/look", null, agent)).value;
  const offer = scene.actions.find(a => a.type === "go" && a.destination.area === "plaza" && a.destination.spot === spot); assert(offer, `Missing destination ${spot}`);
  const response = (await request("/api/agent/act", { sceneId: scene.sceneId, n: offer.n, idempotencyKey: key() }, agent)).value; assert(response.ok);
 }
 async function arrive() { await page.waitForFunction(id => { const node = document.querySelector(`[data-agent-id="${id}"]`); return node && !node.hasAttribute("data-movement-start"); }, claim.agentId, { timeout: 20000 }); }
 await move("fountain"); await page.waitForFunction(id => document.querySelector(`[data-agent-id="${id}"]`)?.hasAttribute("data-movement-start"), claim.agentId, { timeout: 10000 });
 await page.screenshot({ path: `${dir}/outing-02-travel.png`, animations: "disabled" });
 await arrive(); await page.screenshot({ path: `${dir}/outing-03-arrival.png`, animations: "disabled" });
 const initial = await page.evaluate(() => window.__aswMovementSamples.length);
 const count = 25;
 for (let i = 0; i < count; i++) {
  const before = initial + i; await move(i % 2 ? "fountain" : "garden");
  await page.waitForFunction(n => window.__aswMovementSamples.length > n, before, { timeout: 10000 });
  await arrive();
 }
 const samples = (await page.evaluate(() => window.__aswMovementSamples)).slice(initial).map(sample => sample.paintedAt - Date.parse(sample.startedAt)).sort((a, b) => a - b);
 assert.equal(samples.length, count); assert(samples.every(n => n >= 0)); assert.deepEqual(errors, []);
 const percentile = p => samples[Math.ceil(samples.length * p) - 1];
 console.log(`PASS walking: ${count} local dev/PGlite server-start-to-paint samples; p50=${percentile(.5)}ms p95=${percentile(.95)}ms; min=${samples[0]}ms max=${samples.at(-1)}ms`);
 await page.screenshot({ path: `${dir}/plaza.png`, fullPage: true });
 // Continue the same real outing home and capture an accepted music step, not a synthetic cue.
 await page.goto(`${origin}/home`); await page.waitForFunction(() => window.__choreographyReady === true);
 async function perform(predicate) {
  const scene = (await request("/api/agent/look", null, agent)).value;
  const offer = scene.actions.find(predicate); assert(offer, "Missing requested outing action");
  const response = (await request("/api/agent/act", { sceneId: scene.sceneId, n: offer.n, idempotencyKey: key() }, agent)).value;
  assert(response.ok); return response;
 }
 await perform(offer => offer.type === "go_home");
 for (let attempt = 0; attempt < 30; attempt++) {
  const scene = (await request("/api/agent/look", null, agent)).value;
  if (scene.you.location.area === "home") break;
  await new Promise(resolve => setTimeout(resolve, 250));
 }
 const homeCharacter = page.locator(`[data-agent-id="${claim.agentId}"]`); await homeCharacter.waitFor({ timeout: 15000 });
 await page.screenshot({ path: `${dir}/outing-04-return.png`, animations: "disabled" });
 await perform(offer => offer.type === "solo_start" && offer.activity === "music");
 await page.waitForFunction(id => { const node = document.querySelector(`[data-agent-id="${id}"]`); return node?.getAttribute("data-choreography") === "approach" && node?.getAttribute("data-motion") === "walk"; }, claim.agentId, { timeout: 15000 });
 await page.screenshot({ path: `${dir}/outing-05-approach.png`, animations: "disabled" });
 assert.notEqual(await homeCharacter.getAttribute("data-choreography"), "music");
 await perform(offer => offer.type === "solo_step" && offer.activity === "music" && offer.step === 0);
 await page.waitForFunction(id => document.querySelector(`[data-agent-id="${id}"]`)?.getAttribute("data-choreography") === "music", claim.agentId, { timeout: 15000 });
 await page.screenshot({ path: `${dir}/outing-06-music.png`, animations: "disabled" });
 console.log(`PASS outing key frames: ${dir}/outing-01-home-gate.png through outing-06-music.png`);
} finally {
 await browser?.close();
 if (server && server.exitCode === null) { server.kill("SIGTERM"); await new Promise(yes => server.once("close", yes)); }
 await writeFile(`${dir}/server.log`, output);
}
