// Real local app and isolated database; weather is controlled to exercise its visual overlay.
import assert from "node:assert/strict";
import { spawn, execFile } from "node:child_process";
import { createServer } from "node:net";
import { mkdtemp, readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { promisify } from "node:util";
import { chromium } from "@playwright/test";
const probe = createServer();
await new Promise((yes, no) => { probe.once("error", no); probe.listen(0, "127.0.0.1", yes); });
const port = probe.address().port;
await new Promise(yes => probe.close(yes));
const root = process.cwd(), origin = `http://127.0.0.1:${port}`;
const dir = await mkdtemp(resolve(".e2e/place-scenes-"));
const env = { ...process.env, NODE_ENV: "development", PGLITE_DATA_DIR: `${dir}/db`, APP_BASE_URL: origin, NEXT_TELEMETRY_DISABLED: "1" };
delete env.DATABASE_URL; delete env.VERCEL_ENV;
let server, browser, output = "";
try {
 await promisify(execFile)(process.execPath, ["scripts/e2e/migrate.mjs"], { cwd: root, env });
 server = spawn(resolve("node_modules/.bin/next"), ["dev", "--webpack", "--hostname", "127.0.0.1", "--port", String(port)], { cwd: root, env, stdio: ["ignore", "pipe", "pipe"] });
 server.stdout.on("data", data => { output += data; }); server.stderr.on("data", data => { output += data; });
 let ready = false;
 for (let i = 0; i < 120; i++) { try { if ((await fetch(`${origin}/api/human/me`)).status === 401) { ready = true; break; } } catch {} await new Promise(r => setTimeout(r, 500)); }
 assert(ready, `Server did not start: ${output.slice(-1500)}`);
 const key = `scene_${crypto.randomUUID()}`;
 const response = await fetch(`${origin}/api/human/signup`, { method: "POST", headers: { Origin: origin, "Content-Type": "application/json", "Idempotency-Key": key }, body: JSON.stringify({ email: `${crypto.randomUUID()}@example.test`, password: crypto.randomUUID(), publicName: "Scene test", location: { lat: 36, lng: -78.9, label: "Durham, United States", country: "United States", timezone: "America/New_York" }, adultAttested: true, plazaRangeKm: 5, idempotencyKey: key }) });
 assert(response.ok, `Signup failed: ${response.status}`);
 const cookie = response.headers.get("set-cookie")?.split(";")[0]; assert(cookie);
 browser = await chromium.launch({ channel: "chrome", headless: true });
 const context = await browser.newContext({ viewport: { width: 1280, height: 720 }, extraHTTPHeaders: { Cookie: cookie } });
 const page = await context.newPage();
 await page.route("**/api/human/weather", route => route.fulfill({ json: { kind: "rain" } }));
 const places = JSON.parse(await readFile("src/content/world/places.json", "utf8"));
 for (const place of places) {
  await page.goto(`${origin}/places/${place.id}`);
  if (place.id === "activity_room") await page.locator("[data-station-art]").first().waitFor();
  else {
   const image = page.locator(`[data-place-art="${place.id}"]`); await image.waitFor();
   await image.evaluate(img => new Promise((yes, no) => { if (img.complete) return img.naturalWidth ? yes() : no(Error("image failed")); img.onload = yes; img.onerror = no; }));
   if (place.setting === "outdoor") { await page.locator(`[data-place-night="${place.id}"]`).waitFor(); await page.locator('[data-weather="rain"]').waitFor(); }
  }
 }
 await page.goto(`${origin}/activity-room`);
 await page.getByLabel("Activity Room illustration").waitFor();
 assert.equal(await page.locator('[aria-label="Activity Room illustration"] img[src*="station_"]').count(), 4);
 await page.setViewportSize({ width: 390, height: 844 });
 await page.goto(`${origin}/places/willow_lake`); await page.locator('[data-place-art="willow_lake"]').waitFor();
 assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, "mobile overflow");
 console.log(`PASS ${places.length} place pages, four activity stations, outdoor weather, and mobile viewport on free port ${port}.`);
} finally {
 if (browser) await browser.close();
 if (server && server.exitCode === null) { server.kill("SIGTERM"); await new Promise(resolve => server.once("exit", resolve)); }
}
