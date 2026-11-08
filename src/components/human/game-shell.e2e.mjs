// Run with: node src/components/human/game-shell.e2e.mjs
// Uses an isolated local database and synthetic account; screenshots contain no credentials.
import assert from "node:assert/strict";
import { spawn, execFileSync } from "node:child_process";
import { mkdir, mkdtemp } from "node:fs/promises";
import { resolve } from "node:path";


const root = process.cwd();
const port = 3147;
const origin = `http://127.0.0.1:${port}`;
await mkdir(".e2e", { recursive: true });
const dir = await mkdtemp(resolve(".e2e/w147-"));
const env = { ...process.env, NODE_ENV: "development", PGLITE_DATA_DIR: `${dir}/db`, APP_BASE_URL: origin, NEXT_TELEMETRY_DISABLED: "1", PLAYWRIGHT_BROWSERS_PATH: resolve(".e2e/browsers") };
delete env.DATABASE_URL; delete env.VERCEL_ENV;
execFileSync(process.execPath, ["scripts/e2e/migrate.mjs"], { env, stdio: "ignore" });
const server = spawn(resolve("node_modules/.bin/next"), ["dev", "--webpack", "--hostname", "127.0.0.1", "--port", String(port)], { env, stdio: "ignore" });
let browser;
try {
  let ready = false;
  for (let i = 0; i < 90; i++) {
    try { if ((await fetch(`${origin}/api/human/me`)).status === 401) { ready = true; break; } } catch { /* Starting. */ }
    if (server.exitCode !== null) break;
    await new Promise(r => setTimeout(r, 500));
  }
  assert(ready, "isolated server did not start");
  const key = crypto.randomUUID();
  const signup = await fetch(`${origin}/api/human/signup`, { method: "POST", headers: { "Content-Type": "application/json", Origin: origin, "Idempotency-Key": key }, body: JSON.stringify({ email: "w147@example.test", password: crypto.randomUUID(), publicName: "W147", location: { lat: 36, lng: -78.9, label: "Durham, United States", country: "United States", timezone: "America/New_York" }, adultAttested: true, plazaRangeKm: 5, idempotencyKey: key }) });
  assert(signup.ok, `signup: ${signup.status}`);
  const cookie = signup.headers.get("set-cookie")?.split(";")[0];
  assert(cookie, "session cookie missing");
  process.env.PLAYWRIGHT_BROWSERS_PATH = env.PLAYWRIGHT_BROWSERS_PATH;
  const { chromium } = await import("@playwright/test");
  browser = await chromium.launch({ channel: "chromium", headless: true });
  for (const [label, viewport] of [["desktop", { width: 1440, height: 900 }], ["phone", { width: 390, height: 844 }], ["phone-landscape", { width: 844, height: 390 }]]) {
    const context = await browser.newContext({ viewport, reducedMotion: "reduce" });
    await context.route("**/api/human/weather", route => route.fulfill({ json: { kind: "unknown" } }));
    const [name, value] = cookie.split("=");
    await context.addCookies([{ name, value, url: origin }]);
    const page = await context.newPage();
    page.setDefaultTimeout(90_000);
    page.setDefaultNavigationTimeout(90_000);
    for (const [route, screen] of [["/home", "home"], ["/plaza", "plaza"], ["/activity-room/missing", "spectator"]]) {
      await page.goto(origin + route);
      await page.locator(".world-stage").waitFor();
      await page.waitForFunction(() => document.documentElement.dataset.humanReady === "true");
      if (screen === "spectator") await page.getByRole("heading", { name: "Watch a table" }).waitFor();
      const bounds = await page.locator(".world-stage").boundingBox();
      assert(bounds && Math.abs(bounds.width - viewport.width) < 1 && Math.abs(bounds.height - viewport.height) < 1 && Math.abs(bounds.x) < 1 && Math.abs(bounds.y) < 1, `${label} ${screen} does not fill viewport: ${JSON.stringify(bounds)}`);
      if (screen === "home") {
        await page.getByRole("button", { name: "Go to Kitchen" }).click();
        await page.getByRole("region", { name: "Kitchen" }).waitFor();
      }
      if (screen === "spectator") {
        await page.keyboard.press("Escape");
        await page.getByRole("complementary", { name: "watch panel" }).waitFor({ state: "hidden" });
      }
      await page.locator(".world-scene img").evaluateAll(async images => { await Promise.all(images.map(image => image.decode().catch(() => {}))); });
      await page.screenshot({ path: `${dir}/${label}-${screen}.png`, animations: "disabled" });
      await page.getByRole("button", { name: /menu/i }).click();
      await page.getByRole("link", { name: "Delete my account" }).waitFor();
      if (screen === "home") {
        await page.getByRole("navigation", { name: "Home panels" }).getByRole("button", { name: "Cards", exact: true }).click();
        await page.getByRole("complementary", { name: "cards panel" }).waitFor();
        await page.getByRole("button", { name: "Menu", exact: true }).click();
      }
      await page.screenshot({ path: `${dir}/${label}-${screen}-menu.png`, animations: "disabled" });
      await page.keyboard.press("Escape");
      assert.equal(await page.getByRole("complementary", { name: "menu panel" }).count(), 0);
      await page.keyboard.press("Escape");
      assert.equal(await page.getByRole("complementary", { name: "menu panel" }).count(), 1);
    }
    await page.goto(`${origin}/settings`);
    await page.getByRole("heading", { name: "Settings", exact: true }).waitFor();
    assert.equal(await page.locator(".world-stage").count(), 0);
    await context.close();
    console.log(`PASS ${label}: Home, Plaza, spectator, menu, Escape, screenshots and ordinary settings`);
  }
  console.log(`Screenshots: ${dir}`);
} finally {
  await browser?.close();
  server.kill("SIGTERM");
}
