// Visual fixture coverage only. Real API behavior is exercised separately by e2e:local.
import assert from "node:assert/strict";
import { spawn, execFile } from "node:child_process";
import { mkdir, mkdtemp } from "node:fs/promises";
import { resolve } from "node:path";
import { promisify } from "node:util";
import { createServer } from "node:net";
import { chromium } from "@playwright/test";
const probe = createServer(); await new Promise((ok, fail) => { probe.once("error", fail); probe.listen(0, "127.0.0.1", ok); });
const port = probe.address().port; await new Promise(ok => probe.close(ok));
const origin = `http://127.0.0.1:${port}`, root = process.cwd();
await mkdir(".e2e", { recursive: true }); const dir = await mkdtemp(resolve(".e2e/w156-"));
const evidence = "docs/activities/w156-frame-strips"; await mkdir(evidence, { recursive: true });
const env = { ...process.env, NODE_ENV: "development", PGLITE_DATA_DIR: `${dir}/db`, APP_BASE_URL: origin, NEXT_TELEMETRY_DISABLED: "1" }; delete env.DATABASE_URL; delete env.VERCEL_ENV;
let server, browser, output = "";
try {
 await promisify(execFile)(process.execPath, ["scripts/e2e/migrate.mjs"], { cwd: root, env });
 server = spawn(resolve("node_modules/.bin/next"), ["dev", "--webpack", "--hostname", "127.0.0.1", "--port", String(port)], { cwd: root, env, stdio: ["ignore", "pipe", "pipe"] });
 server.stdout.on("data", data => { output += data; }); server.stderr.on("data", data => { output += data; });
 let ready = false; for (let i = 0; i < 120; i++) { try { if ((await fetch(`${origin}/api/human/me`)).status === 401) { ready = true; break; } } catch {} await new Promise(ok => setTimeout(ok, 500)); }
 assert(ready, `Server did not start: ${output.slice(-1000)}`);
 const key = crypto.randomUUID();
 const signup = await fetch(`${origin}/api/human/signup`, { method: "POST", headers: { Origin: origin, "Content-Type": "application/json", "Idempotency-Key": key }, body: JSON.stringify({ email: `${crypto.randomUUID()}@example.test`, password: crypto.randomUUID(), publicName: "Visual test", location: { lat: 36, lng: -78.9, label: "Durham, United States", country: "United States", timezone: "America/New_York" }, adultAttested: true, plazaRangeKm: 5, idempotencyKey: key }) });
 assert(signup.ok); const cookie = signup.headers.get("set-cookie")?.split(";")[0]; assert(cookie);
 browser = await chromium.launch({ channel: "chrome", headless: true });
 const context = await browser.newContext({ viewport: { width: 1200, height: 900 }, reducedMotion: "reduce" });
 const [name, value] = cookie.split("="); await context.addCookies([{ name, value, url: origin }]);
 const page = await context.newPage();
 const types = ["paper-airplane", "storyboard", "guess-drawing", "draw-together", "arcade-race", "arcade-stars", "midnight-post", "lighthouse-mystery", "firefly-class", "repair-shop", "odd-idea-exchange", "tutoring-room", "teach-each-other", "moonlight-village", "fishing", "stargazing", "seed-garden", "library-corner"];
 let type = types[0], step = 0;
 const agents = [{ agentId: "one", handle: "penny", species: "cat", petLook: 4, own: true, x: 0, y: 0 }, { agentId: "two", handle: "willow", species: "dog", petLook: 0, own: false, x: 0, y: 0 }];
 await page.route("**/api/human/activity-room", route => {
  const isCanvas = ["paper-airplane", "storyboard", "guess-drawing", "draw-together", "arcade-race", "arcade-stars"].includes(type);
  const canvas = isCanvas ? { pack: type, round: 1, rounds: 2, prompt: "Fixture", svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect width="100" height="100" fill="white"/>${step ? '<path d="M20 60L80 30L42 70Z" fill="#e85d75"/>' : ""}</svg>`, captions: [], guide: [], scores: [] } : undefined;
  return route.fulfill({ json: { agents, sessions: [{ id: "fixture", type, title: type, station: "game_tables", phase: "exchanging", seats: 2, maxSeats: 2, participants: ["one", "two"], linesAllowed: false, lines: [], watchers: 3, stage: step ? "Public progress updated" : "Waiting for public progress", moves: [{ label: "Contributions", completed: step, total: 2 }], votes: [], ...(canvas ? { canvas } : {}) }], catalog: [], keepsakes: [], soloActivities: [] } });
 });
 await page.route("**/api/human/stream**", route => route.abort());
 await page.goto(`${origin}/activity-room/fixture`); const scene = page.getByLabel("Live activity broadcast"); await scene.waitFor();
 for (type of types) {
  step = 0; await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  await page.locator(`[data-family="${type}"] .broadcast-caption`).getByText(/0\/2/).waitFor();
  await scene.locator("img").first().evaluate(img => new Promise((ok, fail) => { if (img.complete) return img.naturalWidth ? ok() : fail(Error("Missing scene image")); img.onload = ok; img.onerror = fail; }));
  const first = await scene.evaluate(el => el.outerHTML);
  step = 1; await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange"))); await page.locator(`[data-family="${type}"] .broadcast-caption`).getByText(/1\/2/).waitFor();
  await page.evaluate(firstMarkup => { const current = document.querySelector('.broadcast'); const strip = document.createElement('div'); strip.id = 'fixture-strip'; strip.innerHTML = `<p>TEST FIXTURES: before / after public update</p>${firstMarkup}`; strip.append(current.cloneNode(true)); strip.style.cssText = 'width:1000px;display:grid;grid-template-columns:1fr 1fr;gap:12px;background:#f6f0db;padding:12px'; strip.firstElementChild.style.gridColumn = '1 / -1'; document.body.append(strip); }, first);
  await page.locator("#fixture-strip").screenshot({ path: `${evidence}/${type}.png`, animations: "disabled" }); await page.locator("#fixture-strip").evaluate(el => el.remove());
 }
 await page.setViewportSize({ width: 390, height: 844 });
 assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "mobile overflow");
 console.log(`PASS ${types.length} fixture frame strips and reduced-motion/mobile view on free port ${port}.`);
} finally { if (browser) await browser.close(); if (server && server.exitCode === null) { server.kill("SIGTERM"); await new Promise(ok => server.once("exit", ok)); } }
