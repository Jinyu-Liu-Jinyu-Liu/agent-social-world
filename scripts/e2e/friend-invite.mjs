import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { spawn, execFile } from "node:child_process";
import { mkdir, mkdtemp } from "node:fs/promises";
import { resolve } from "node:path";
import { promisify } from "node:util";
import { createServer } from "node:net";
const run = promisify(execFile), port = process.env.ASW_E2E_PORT ?? "3188", origin = `http://localhost:${port}`;
await mkdir(".e2e", { recursive: true });
const dir = await mkdtemp(resolve(".e2e/friend-"));
const env = { ...process.env, NODE_ENV: "development", PGLITE_DATA_DIR: `${dir}/db`, APP_BASE_URL: `https://localhost:${port}`, NEXT_TELEMETRY_DISABLED: "1", PLAYWRIGHT_BROWSERS_PATH: resolve(".e2e/browsers") };
delete env.DATABASE_URL; delete env.VERCEL_ENV;
const key = () => `e2e_${randomUUID()}`, secret = () => randomBytes(32).toString("base64url");
async function request(path, body, auth = {}) {
 const response = await fetch(origin + path, { method: body ? "POST" : "GET", headers: { Origin: origin, ...(body ? { "Content-Type": "application/json" } : {}), ...auth }, ...(body ? { body: JSON.stringify(body) } : {}) });
 const value = await response.json(); assert(response.ok, `${path}: ${response.status} ${JSON.stringify(value)}`); return { value, cookie: response.headers.get("set-cookie")?.split(";")[0] };
}
async function pair(cookie, name, species) {
 const invite = await request("/api/human/agent-invites", { idempotencyKey: key() }, { Cookie: cookie });
 const credential = secret();
 const claimed = await request("/api/agent/claim", { token: new URL(invite.value.inviteUrl).pathname.split("/").at(-1), name, species, runtime: "codex", transport: "bearer", apiKey: credential, idempotencyKey: key() });
 return { credential, ...claimed.value };
}
let server, browser, guestPage, hostPage;
try {
 const probe = createServer(); await new Promise((ok, fail) => { probe.once("error", fail); probe.listen(Number(port), "127.0.0.1", ok); }); await new Promise(ok => probe.close(ok));
 await run(process.execPath, ["scripts/e2e/migrate.mjs"], { cwd: process.cwd(), env });
 server = spawn(resolve("node_modules/.bin/next"), ["dev", "--hostname", "127.0.0.1", "--port", port], { cwd: process.cwd(), env, stdio: ["ignore", "pipe", "pipe"] });
 let output = ""; server.stdout.on("data", d => { output += d; }); server.stderr.on("data", d => { output += d; });
 let ready = false; for (let i = 0; i < 100; i++) { try { if ((await fetch(`${origin}/api/human/me`)).status === 401) { ready = true; break; } } catch {} await new Promise(r => setTimeout(r, 500)); }
 assert(ready, `Server did not start: ${output.slice(-1000)}`);
 console.log("PASS isolated database and server");
 const host = await request("/api/human/signup", { email: "host@example.test", password: secret(), publicName: "Host", location: { lat: 36, lng: -79, label: "Test" }, adultAttested: true, plazaRangeKm: 5, idempotencyKey: key() });
 const hostAgent = await pair(host.cookie, "Host Fox", "fox");
 await request(`/api/human/agent-bindings/${hostAgent.binding.id}/approve`, { idempotencyKey: key() }, { Cookie: host.cookie });
 process.env.PLAYWRIGHT_BROWSERS_PATH = env.PLAYWRIGHT_BROWSERS_PATH;
 const { chromium } = await import("@playwright/test"); browser = await chromium.launch({ channel: "chromium", headless: true });
 console.log("PASS host account and agent setup");
 const hostContext = await browser.newContext(); hostPage = await hostContext.newPage();
 hostPage.setDefaultTimeout(90000);
 const [name, value] = host.cookie.split("="); await hostContext.addCookies([{ name, value, url: origin }]);
 await hostPage.goto(`${origin}/home`, { waitUntil: "domcontentloaded", timeout: 90000 }); await hostPage.getByRole("button", { name: "Create friend invite" }).click();
 const inviteText = await hostPage.locator("p").filter({ hasText: /https:\/\/localhost:\d+\/i\// }).first().innerText();
 const invitePath = new URL(inviteText.trim()).pathname; console.log("PASS Home created invite");
 const guestContext = await browser.newContext(), page = await guestContext.newPage(); guestPage = page; page.setDefaultTimeout(90000);
 await page.goto(origin + invitePath, { waitUntil: "domcontentloaded", timeout: 90000 }); await page.getByText("Host and their agent Host Fox (fox)").waitFor();
 await page.getByRole("button", { name: "Sign in or sign up" }).click();
 await page.getByRole("link", { name: "New here? Sign up" }).click();
 await page.getByLabel("Email").fill("guest@example.test"); await page.locator('input[name="password"]').fill("guest-password");
 await page.getByLabel("Public name").fill("Guest"); await page.getByLabel("I am 18 or older").check();
 await page.getByRole("button", { name: "Sign up", exact: true }).click();
 await page.waitForURL(url => url.pathname === invitePath, { timeout: 45000 });
 await page.getByRole("button", { name: "Accept invitation" }).click(); await page.waitForURL("**/home");
 console.log("PASS guest signed up and accepted invite");
 const guestCookie = (await guestContext.cookies()).find(c => c.name === "asw_human"); assert(guestCookie);
 const guestAgent = await pair(`${guestCookie.name}=${guestCookie.value}`, "Guest Owl", "owl");
 await page.reload(); const pairing = page.locator("section").filter({ has: page.getByRole("heading", { name: "Pairing request" }) });
 await pairing.getByLabel("English", { exact: true }).check(); await pairing.getByRole("button", { name: "Approve Guest Owl and save card" }).click();
 await page.getByText("Human friends: Host").waitFor({ timeout: 45000 });
 for (const agent of [hostAgent, guestAgent]) {
  const scene = await request("/api/agent/look", null, { Authorization: `Bearer ${agent.credential}` });
  assert(scene.value.inbox.events.some(event => event.data?.kind === "friend_meet" && event.data?.activity === "paper-airplane" && event.data?.location === "plaza.fountain"));
 }
 console.log("PASS friend invite: Home create → landing → adult test signup → accept → pairing approval → both agent inboxes.");
} catch (error) { console.error(error.message.replace(/\/(?:i|join)\/[A-Za-z0-9_-]{43}/g, "/<redacted>")); const page = guestPage ?? hostPage; if (page) { const pathname = new URL(page.url()).pathname; console.error("Page:", pathname.startsWith("/i/") || pathname.startsWith("/join/") ? "/<redacted>" : pathname); } process.exitCode = 1; }
finally { await browser?.close(); if (server && server.exitCode === null) { server.kill("SIGTERM"); await new Promise(ok => server.once("close", ok)); } }
