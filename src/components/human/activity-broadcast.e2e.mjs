// Isolated browser mechanics test with explicitly synthetic public API snapshots.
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
await mkdir(".e2e", { recursive: true }); const dir = await mkdtemp(resolve(".e2e/w156-broadcast-"));
const env = { ...process.env, NODE_ENV: "development", PGLITE_DATA_DIR: `${dir}/db`, APP_BASE_URL: origin, NEXT_TELEMETRY_DISABLED: "1" }; delete env.DATABASE_URL; delete env.VERCEL_ENV;
let server, browser, output = "";
try {
 await promisify(execFile)(process.execPath, ["scripts/e2e/migrate.mjs"], { cwd: root, env });
 server = spawn(resolve("node_modules/.bin/next"), ["dev", "--webpack", "--hostname", "127.0.0.1", "--port", String(port)], { cwd: root, env, stdio: ["ignore", "pipe", "pipe"] });
 server.stdout.on("data", data => { output += data; }); server.stderr.on("data", data => { output += data; });
 let ready = false; for (let i = 0; i < 120; i++) { try { if ((await fetch(`${origin}/api/human/me`)).status === 401) { ready = true; break; } } catch {} await new Promise(ok => setTimeout(ok, 500)); }
 assert(ready, `Server did not start: ${output.slice(-1000)}`);
 const key = crypto.randomUUID();
 const signup = await fetch(`${origin}/api/human/signup`, { method: "POST", headers: { Origin: origin, "Content-Type": "application/json", "Idempotency-Key": key }, body: JSON.stringify({ email: `${crypto.randomUUID()}@example.test`, password: crypto.randomUUID(), publicName: "Broadcast test", location: { lat: 36, lng: -78.9, label: "Durham, United States", country: "United States", timezone: "America/New_York" }, adultAttested: true, plazaRangeKm: 5, idempotencyKey: key }) });
 assert(signup.ok); const cookie = signup.headers.get("set-cookie")?.split(";")[0]; assert(cookie);
 browser = await chromium.launch({ channel: "chrome", headless: true });
 const context = await browser.newContext({ viewport: { width: 1200, height: 900 }, reducedMotion: "no-preference" });
 const [name, value] = cookie.split("="); await context.addCookies([{ name, value, url: origin }]); const page = await context.newPage(); page.setDefaultTimeout(90000);
 let progress = 0, watchers = 2, linesAllowed = true;
 const agents = [{ agentId: "one", handle: "penny", species: "cat", petLook: 4, own: true, x: 0, y: 0 }, { agentId: "two", handle: "willow", species: "dog", petLook: 0, own: false, x: 0, y: 0 }];
 await page.route("**/api/human/activity-room", route => route.fulfill({ json: { agents, sessions: [{ id: "fixture", type: "paper-airplane", title: "Airplanes", station: "classroom", phase: "exchanging", seats: 2, maxSeats: 2, participants: ["one", "two"], linesAllowed, lines: linesAllowed ? [] : ["SECRET_PRIVATE_TEXT"], watchers, stage: progress ? "Public update" : "Waiting", moves: [{ label: "Contributions", completed: progress, total: 2 }], votes: [], canvas: { pack: "paper-airplane", round: 1, rounds: 2, prompt: "Fixture", svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect width="${progress ? 50 : 20}" height="20"/><animate attributeName="x"/></svg>`, captions: [], guide: [], scores: [] } }], catalog: [], keepsakes: [], soloActivities: [] } }));
 await page.route("**/api/human/stream**", route => route.abort());
 await page.goto(`${origin}/activity-room/fixture`, { waitUntil: "domcontentloaded", timeout: 120000 }); const scene = page.getByLabel("Live activity broadcast"); await scene.waitFor();
 assert.equal(await scene.locator('[data-art-path="/assets/activity-broadcast/scenes/paper-airplane.png"]').count(), 1);
 const replay = scene.getByRole("button", { name: "Replay last update" }); assert(await replay.isDisabled());
 const refresh = () => page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
 watchers = 3; await refresh(); await scene.getByText(/3 watching/).waitFor(); assert(await replay.isDisabled(), "viewer counts must not trigger effects");
 progress = 1; await refresh(); await scene.getByText(/Public update/).waitFor(); assert(await replay.isEnabled());
 assert.equal(await scene.locator("[data-camera]").getAttribute("data-camera"), "canvas");
 await replay.click(); assert.equal(await scene.locator("[data-camera]").getAttribute("data-replay-frame"), "before"); await scene.getByText(/Waiting/).waitFor();
 await page.waitForFunction(() => document.querySelector('[data-replay-frame="after"]')); await scene.getByText(/Public update/).waitFor();
 linesAllowed = false; await refresh(); await page.getByText(/Lines are hidden/).waitFor();
 assert.equal(await scene.locator("[data-camera]").getAttribute("data-replay-frame"), "live"); assert(await replay.isDisabled());
 assert(!(await page.locator("body").textContent()).includes("SECRET_PRIVATE_TEXT"));
 await page.emulateMedia({ reducedMotion: "reduce" });
 await page.waitForFunction(() => !decodeURIComponent(document.querySelector('img[alt="Public activity artwork"]').getAttribute('src')).includes('<animate'));
 assert.equal(await scene.locator("[data-camera]").evaluate(el => getComputedStyle(el).transitionProperty), "none");
 await page.setViewportSize({ width: 390, height: 844 }); assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "mobile overflow");
 console.log(`PASS broadcast snapshot cuts, viewer count, actual before/after replay, privacy revocation, reduced motion, placeholders and mobile; free port ${port}.`);
} finally { if (browser) await browser.close(); if (server && server.exitCode === null) { server.kill("SIGTERM"); await new Promise(ok => server.once("exit", ok)); } }
