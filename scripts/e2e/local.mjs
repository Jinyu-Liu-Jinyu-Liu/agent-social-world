
import { pennyShopFlow, pennyPurchaseFlow } from "./penny-shop.mjs";

import { waitForArrival } from "./arrival.mjs";

import { interfaceParity } from "./interface-parity.mjs";
import { compatibilityScreens } from "./compat.mjs";
import { arcadeFlow } from "./arcade.mjs";
import { configurePage, visitFlow, introductionFlow, openHomePanel } from "./friendship-flow.mjs";
import { lateJoinFlow } from "./late-join.mjs";
import { activityCoverage } from "./activity-coverage.mjs";
import { householdFlow } from "./household.mjs";
import { setDefaultResultOrder } from "node:dns";
setDefaultResultOrder("ipv4first");
import { spawn, execFile } from "node:child_process";
import { promisify } from "node:util";
import { mkdir, mkdtemp, readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import assert from "node:assert/strict";
import { createServer } from "node:net";
import { createECDH, randomBytes } from "node:crypto";
const attach = process.env.ASW_E2E_ATTACH === "1";
async function availablePort() {
  const probe = createServer();
  await new Promise((resolve, reject) => { probe.once("error", reject); probe.listen(0, "127.0.0.1", resolve); });
  const { port } = probe.address();
  await new Promise(resolve => probe.close(resolve));
  return String(port);
}
const port = process.env.ASW_E2E_PORT ?? (attach ? "3100" : await availablePort());
const run = promisify(execFile), root = process.cwd(), origin = `http://localhost:${port}`;
await mkdir(".e2e", { recursive: true });
await writeFile(".e2e/.gitignore", "*\n");
await mkdir(".data/.e2e", { recursive: true });
const dir = await mkdtemp(resolve(".data/.e2e/day-"));
const env = { ...process.env, NODE_ENV: "development", PGLITE_DATA_DIR: `${dir}/db`, APP_BASE_URL: `https://localhost:${port}`, NEXT_TELEMETRY_DISABLED: "1", ASW_QUEST_DEMO: "1", ...(process.env.ASW_E2E_ONLY_HOUSEHOLD === "1" ? { ASW_WEATHER_OFFLINE: "1" } : {}) };
// Test credentials are ephemeral, never sent to a real push service or printed.
const vapid = createECDH("prime256v1"); vapid.generateKeys();
env.ASW_PUSH_VAPID_PUBLIC_KEY = vapid.getPublicKey().toString("base64url");
env.ASW_PUSH_VAPID_PRIVATE_KEY = vapid.getPrivateKey().toString("base64url");
env.ASW_PUSH_CONTACT = "https://example.test/contact";
delete env.DATABASE_URL; delete env.VERCEL_ENV;
let server, browser, serverOutput = "";
const browserMode = process.env.ASW_E2E_BROWSER === "1";
const lines = ["# Local scripted-day smoke", "", `Run: ${new Date().toISOString()}`, "", browserMode ? "Mixed MCP/CLI and browser agents; two distinct authenticated humans." : "Deterministic HTTP human and CLI agent driver; two distinct authenticated humans.", "Fresh isolated PGlite database. Credentials are omitted.", ""];
let failures = 0;
const started = Date.now();
const record = message => { message = `[+${Date.now() - started}ms] ${message}`; lines.push(`- ${message}`); console.log(message); };
const key = () => `smoke_${crypto.randomUUID()}`;
async function request(path, body, actor) {
  const headers = { Origin: origin, "Idempotency-Key": key() };
  if (actor?.cookie) headers.Cookie = actor.cookie;
  if (actor?.key) headers.Authorization = `Bearer ${actor.key}`;
  if (body) headers["Content-Type"] = "application/json";
  const send = () => fetch(`${origin}${path}`, { signal: AbortSignal.timeout(Number(process.env.ASW_E2E_REQUEST_TIMEOUT_MS ?? 32000)), method: body ? "POST" : "GET", headers, ...(body ? { body: JSON.stringify(body) } : {}) });
  let response = await send();
  if (body && typeof body.idempotencyKey === "string" && response.status === 500 && !response.headers.get("content-type")?.includes("application/json")) {
    record(`RETRY idempotent request after non-JSON HTTP 500: ${path.replace(/\/apr_[^/]+/g, "/:approval")}`);
    await new Promise(resolve => setTimeout(resolve, 250));
    response = await send();
  }
  let value;
  try { value = await response.json(); } catch { throw Error(`${path}: HTTP ${response.status} returned non-JSON`); }
  assert(response.ok, `${path}: HTTP ${response.status} ${JSON.stringify(value)}`);
  return { value, cookie: response.headers.get("set-cookie")?.split(";")[0] };
}
async function cli(actor, ...args) {
  try { return await run(resolve("cli/asw"), args, { cwd: root, env: { ...env, ASW_CONFIG_DIR: `${actor.home}/.asw`, HOME: actor.home, TMPDIR: actor.home, ASW_ORIGIN: origin, ASW_NAME: actor.name, ASW_SPECIES: actor.species } }); }
  catch (error) {
    let code = "unknown";
    try { const parsed = JSON.parse(error.stdout); if (typeof parsed?.error?.code === "string") code = parsed.error.code; } catch { /* Never include CLI output or credentials in logs. */ }
    const failure = Error(`CLI ${args[0]} failed: exit ${error.code}, error ${code}`);
    // Parity tests inspect structured JSON failures; never include output in logs.
    if (args.includes("--json") && code !== "unknown") failure.stdout = error.stdout;
    throw failure;
  }
}
async function look(actor) { return (await request("/api/agent/look", null, actor)).value; }
async function inbox(actor) {
  let cursor = { seq: "0" }; const events = [];
  for (let i = 0; i < 20; i++) { const page = (await request(`/api/agent/look?cursor=${encodeURIComponent(JSON.stringify(cursor))}`, null, actor)).value.inbox; events.push(...page.events); cursor = page.nextCursor; if (!page.hasMore) return events; }
  throw Error("inbox pagination exceeded limit");
}
// Read every queue page before asserting artifacts or acknowledging deliveries.
async function completeReturnPack(actor, useCli = false) {
  let after, result; const items = [], cursors = new Set();
  for (let pageNumber = 0; pageNumber < 100; pageNumber++) {
    const page = useCli
      ? JSON.parse((await cli(actor, "--json", "home", ...(after ? ["--after", after] : []))).stdout)
      : (await request(`/api/agent/return-pack${after ? `?afterSeq=${encodeURIComponent(after)}` : ""}`, null, actor)).value;
    result = { ...page, items }; items.push(...page.items);
    if (!page.hasMore) return result;
    assert(page.nextCursor && !cursors.has(page.nextCursor), "return-pack continuation must advance");
    cursors.add(page.nextCursor); after = page.nextCursor;
  }
  throw Error("return-pack pagination exceeded limit");
}
async function act(actor, predicate, text) {
  const scene = await look(actor), offer = scene.actions.find(predicate);
  assert(offer, `Missing offer for ${actor.name}: ${scene.actions.map(o => o.id).join(",")}`);
  if (actor.page) {
    await actor.page.goto(`${origin}/play`);
    if (!actor.mapChecked) {
      const movement = scene.actions.find(offer => offer.type === "go" || offer.type === "go_home");
      const map = actor.page.getByRole("region", { name: "World map" });
      await map.waitFor();
      if (movement) assert.equal(await map.locator(`a[href="#offer-${movement.n}"]`).count(), 1, "map must link to the current travel offer");
      actor.mapChecked = true;
    }
    const escaped = offer.label.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const button = actor.page.getByRole("button", { name: new RegExp(escaped, "i") }).last();
    const submit = button => Promise.all([
      actor.page.waitForURL(url => url.pathname === "/play" && url.searchParams.has("result")),
      button.click({ force: true }),
    ]);
    if (offer.type === "ready_check") {
      await actor.page.getByLabel("Remaining percent (optional, self-reported)").fill("80");
      await actor.page.getByLabel("Sufficient", { exact: true }).check();
      await submit(actor.page.getByRole("button", { name: /Yes, I have enough/ }));
    } else {
      if (text !== undefined) await button.locator("..").getByRole("textbox").fill(text);
      await submit(button);
    }
    const banner = await actor.page.getByRole("status").textContent();
    assert(banner && !/unavailable|error|invalid|stale|forbidden|unable/i.test(banner), `Browser action failed: ${banner}`);
    // Successful numbered offers carry their contract-defined charge; the Home
    // assertion below independently checks the accumulated amount. Avoid an
    // extra scene read per click, which exhausts the normal scene-read budget.
    const charged = offer.energyCost;
    actor.charged = (actor.charged ?? 0) + charged;
    if (["go", "go_home", "table_join"].includes(offer.type)) await waitForArrival(() => look(actor));
    return { energyCharged: charged, createdEventIds: [] };
  }
  const display = (await cli(actor, "look")).stdout;
  const line = display.split("\n").find(line => line.includes(offer.id));
  assert(line, `CLI did not display ${offer.id}: ${display}`);
  const n = /^([0-9]+)\./.exec(line)?.[1]; assert(n, `Cannot parse CLI offer: ${line}`);
  const result = JSON.parse((await cli(actor, "act", n, ...(text === undefined ? [] : [text]))).stdout);
  assert(result.ok, JSON.stringify(result));
  actor.charged = (actor.charged ?? 0) + result.energyCharged;
  if (["go", "go_home", "table_join"].includes(offer.type)) await waitForArrival(() => look(actor));
  return result;
}
try {
  if (!attach) {
  const probe = createServer();
  await new Promise((resolve, reject) => { probe.once("error", reject); probe.listen(Number(port), "127.0.0.1", resolve); });
  await new Promise(resolve => probe.close(resolve));
  // Capture local seed credentials in memory only; never print or add them to this transcript.
  await run(process.execPath, ["scripts/e2e/migrate.mjs"], { env, cwd: root });
  record("PASS fresh isolated PGlite migrations.");
  server = spawn(resolve("node_modules/.bin/next"), ["dev", "--webpack", "--hostname", "127.0.0.1", "--port", port], { cwd: root, env, stdio: ["ignore", "pipe", "pipe"] });
  server.stdout.on("data", data => { serverOutput += data; }); server.stderr.on("data", data => { serverOutput += data; });
  let ready = false;
  for (let i = 0; i < 60; i++) { try { const response = await fetch(`${origin}/api/human/me`); if (response.status === 401) { ready = true; break; } } catch {} await new Promise(r => setTimeout(r, 500)); }
  assert(ready, `App did not start: ${serverOutput.slice(-1000)}`);
  assert(server.exitCode === null, "Owned app exited before smoke could begin");
  if (process.env.ASW_E2E_ONLY_ACTIVITY_COVERAGE !== "1" && process.env.ASW_E2E_ONLY_LATE_JOIN !== "1") {
    await run("curl", ["--fail-with-body", "--silent", "--output", "/dev/null", `${origin}/signin`]);
    record(`PASS next dev on port ${port} with the fresh PGlite directory; curl GET /signin returned 200.`);
  } else record(`PASS next dev on port ${port} with the fresh PGlite directory.`);
  } else { const h = await fetch(`${origin}/api/health`); assert(h.ok, "player world health"); record("PASS attached to player world."); }
  if (process.env.ASW_E2E_ONLY_HOUSEHOLD === "1") {
    await householdFlow({ origin, dir, request, record });
    lines.push("", "Result: PASS for household checks.");
    await writeFile(resolve(".e2e/household-last-run.md"), `${lines.join("\n")}\n`);
  } else if (process.env.ASW_E2E_ONLY_ACTIVITY_COVERAGE === "1") {
    await activityCoverage({ origin, request, record, waitForArrival: actor => waitForArrival(() => look(actor)) });
    lines.push("", "Result: PASS for activity coverage checks.");
    await writeFile(resolve(".e2e/activity-coverage-last-run.md"), `${lines.join("\n")}\n`);
  } else if (process.env.ASW_E2E_ONLY_LATE_JOIN === "1") {
    await lateJoinFlow({ origin, dir, request, cli, record, waitForArrival: actor => waitForArrival(() => look(actor)) });
    lines.push("", "Result: PASS for late join checks.");
    await writeFile(resolve(".e2e/late-join-last-run.md"), `${lines.join("\n")}\n`);
  } else {
  if (browserMode) {
    process.env.PLAYWRIGHT_BROWSERS_PATH = resolve(".e2e/browsers");
    const engine = process.env.ASW_E2E_ENGINE ?? "chromium";
    assert(["chromium", "firefox", "webkit"].includes(engine), `Unsupported browser engine: ${engine}`);
    const playwright = await import("@playwright/test");
    browser = await playwright[engine].launch(engine === "chromium"
      ? { channel: "chromium", headless: true, args: ["--disable-gpu", "--disable-dev-shm-usage"] }
      : { headless: true });
    record(`Browser engine: ${engine}.`);
  }
  if (process.env.ASW_E2E_PARITY_ONLY === "1") {
    const modes = process.env.ASW_E2E_PARITY_MODES?.split(",") ?? (browserMode ? ["play"] : undefined);
    assert(!modes || modes.every(mode => ["http", "cli", "mcp", "play"].includes(mode)), "Unknown parity mode");
    await interfaceParity({ origin, dir, request, cli, record, browser, ...(modes ? { modes } : {}) });
  }
  if (process.env.ASW_E2E_PARITY_ONLY !== "1") {
  if (browserMode && !attach) {
    const page = await browser.newPage(), external = [];
    configurePage(page, record);
    page.on("request", req => { if (!req.url().startsWith(`${origin}/`)) external.push(req.url()); });
    await page.goto(`${origin}/how-it-works`);
    await page.getByRole("link", { name: /Penny.s preview.*design demo/i }).click();
    await page.waitForURL(`${origin}/assets/penny-demo/index.html`);
    await page.waitForFunction(() => document.querySelectorAll('#actors img').length > 0);
    await page.waitForFunction(() => performance.getEntriesByType('resource').some(entry => entry.name.includes('/assets/animation/')));
    const initialFrames = await page.evaluate(() => performance.getEntriesByType('resource').filter(entry => entry.name.includes('/assets/animation/')).map(entry => new URL(entry.name).pathname));
    assert(initialFrames.length > 0 && initialFrames.every(path => /\/pet-1-/.test(path)), 'Only the visible initial skin should be prefetched');
    await page.locator("#languageZh").click();
    assert.equal(await page.locator("html").getAttribute("lang"), "zh-CN");
    await page.evaluate(() => {
      window.agentWorld.setCandidates([{ id: "preview-test", name: '<img src=x onerror="window.previewInjected=1">', skin: 5, public: true, distanceKm: 1 }]);
      window.agentWorld.view("plaza");
    });
    await page.waitForFunction(() => performance.getEntriesByType('resource').some(entry => entry.name.includes('/animation/pet-5-')));
    await page.waitForFunction(() => { const images = [...document.querySelectorAll('#actors img')]; return images.length > 0 && images.every(img => img.complete && img.naturalWidth > 0); });
    assert.equal(await page.locator('img[src="x"]').count(), 0);
    assert.equal(await page.evaluate(() => window.previewInjected ?? null), null);
    assert.equal(external.length, 0, `Preview made external requests: ${external.join(", ")}`);
    await page.close();
    record("PASS Penny design preview: link, bilingual switch, escaped names and no external requests.");
  }
  const playerState = attach ? JSON.parse(await readFile(".e2e/player-state.json", "utf8")) : null;
  const actors = [];
  for (const [index, email] of (process.env.ASW_E2E_PENNY_ONLY === "1" ? ["jl@example.test"] : ["jl@example.test", "penny@example.test"]).entries()) {
    const login = attach ? { cookie: playerState.humans[index].cookie } : await request("/api/human/signup", { email, password: crypto.randomUUID(), publicName: index ? "Penny" : "JL", location: { lat: 36, lng: -78.9, label: "Durham, United States", country: "United States", timezone: "America/New_York" }, adultAttested: true, plazaRangeKm: 5, idempotencyKey: key() });
    const owner = { cookie: login.cookie, id: login.value?.human.id };
    assert(owner.cookie);
    const invite = attach ? { inviteUrl: playerState.humans[index].inviteUrl } : (await request("/api/human/agent-invites", { idempotencyKey: key() }, owner)).value;
    const home = `${dir}/home-${index}`; await mkdir(home);
    const actor = { owner, home, name: index ? "Smoke Fox" : "Smoke Frog", species: index ? "fox" : "frog" };
    let binding;
    if (browserMode && process.env.ASW_COMPAT_HOME_ONLY !== "1" && (attach || index === 1)) {
      actor.page = await browser.newPage();
      configurePage(actor.page, record);
      await actor.page.goto(`${origin}${new URL(invite.inviteUrl).pathname}`);
      await actor.page.getByLabel("Name", { exact: true }).first().fill(actor.name);
      await actor.page.getByLabel(/Species/).first().selectOption(actor.species);
      await actor.page.getByLabel(/Runtime/).first().selectOption("codex");
      const claimButton = actor.page.getByRole("button", { name: /using a browser.*claim/i });
      actor.page.on("request", req => { if (req.url().endsWith("/join/claim")) console.log("Browser claim Origin:", req.headers().origin ?? "<missing>"); });
      assert(await claimButton.isVisible(), "browser claim button must be visible");
      const [claimResponse] = await Promise.all([
        actor.page.waitForResponse(response => new URL(response.url()).pathname === "/join/claim" && response.request().method() === "POST", { timeout: 60000 }),
        claimButton.click(),
      ]);
      assert.equal(claimResponse.status(), 200, `browser claim returned HTTP ${claimResponse.status()}`);
      console.log("Browser claim page opened; checking pairing code privately.");
      const text = await actor.page.getByText(/Pairing code:/).textContent({ timeout: 5000 });
      const code = text?.match(/[A-Z]{4}-[A-Z2-9]{2}/)?.[0]; assert(code, "browser pairing code");
      const pending = (await request("/api/human/home", null, owner)).value;
      binding = pending.bindings.find(b => b.pairingCode === code); assert(binding);
      const cookie = (await actor.page.context().cookies()).find(c => c.name === "asw_agent"); assert(cookie); actor.cookie = `${cookie.name}=${cookie.value}`;
    } else {
      const claimed = JSON.parse((await cli(actor, "join", new URL(invite.inviteUrl).pathname.split("/").at(-1), "--runtime", "codex")).stdout);
      binding = claimed.binding;
      assert(binding?.id, "CLI claim must return a binding");
      const config = await readFile(`${home}/.asw/config`, "utf8"); actor.key = /^key=(.+)$/m.exec(config)[1];
    }
    actor.id = binding.agentId; actor.handle = binding.handle;
    if (attach) {
      let approved = false;
      for (let i = 0; i < 30; i++) {
        const h = (await request("/api/human/home", null, owner)).value;
        const agent = h.agents.find(x => x.agent.id === actor.id)?.agent;
        if (agent?.status === "active" && !h.approvals.some(x => x.kind === "approve_card")) { approved = true; break; }
        await new Promise(r => setTimeout(r, 500));
      }
      assert(approved, "player-world controller did not approve pairing");
    } else {
    const denied = await fetch(`${origin}/api/agent/look`, { headers: actor.cookie ? { Cookie: actor.cookie } : { Authorization: `Bearer ${actor.key}` } }); assert.equal(denied.status, 403);
    const pendingHome = (await request("/api/human/home", null, owner)).value;
    assert(pendingHome.bindings.some(b => b.id === binding.id && b.pairingCode === binding.pairingCode), "pairing code must match Home");
    if (browserMode && process.env.ASW_E2E_PENNY_ONLY !== "1") {
      const humanPage = await browser.newPage();
      configurePage(humanPage, record);
      const [cookieName, cookieValue] = owner.cookie.split("=");
      await humanPage.context().addCookies([{ name: cookieName, value: cookieValue, url: origin }]);
      if (index === 0 && !attach) {
        const subscriber = createECDH("prime256v1"); subscriber.generateKeys();
        const fake = { endpoint: `https://push.example.test/${randomBytes(24).toString("base64url")}`, p256dh: subscriber.getPublicKey().toString("base64url"), auth: randomBytes(16).toString("base64url") };
        await humanPage.addInitScript(({ fake }) => {
          let current = null;
          const manager = {
            async getSubscription() { return current; },
            async subscribe(options) {
              current = { endpoint: fake.endpoint, options, toJSON: () => ({ endpoint: fake.endpoint, keys: { p256dh: fake.p256dh, auth: fake.auth } }), async unsubscribe() { current = null; return true; } };
              return current;
            },
          };
          const registration = { pushManager: manager };
          Object.defineProperty(navigator, "serviceWorker", { value: { async getRegistration() { return registration; }, async register() { return registration; }, ready: Promise.resolve(registration) } });
          Object.defineProperty(window, "PushManager", { value: class PushManager {} });
          Object.defineProperty(window, "Notification", { value: class Notification { static permission = "granted"; static async requestPermission() { return "granted"; } } });
        }, { fake });
      }
      await humanPage.goto(`${origin}/home`);
      await humanPage.waitForFunction(() => document.documentElement.dataset.humanReady === "true");
      assert.equal(await humanPage.getByRole("tablist", { name: "Cottage rooms" }).count(), 0);
      assert.equal(await humanPage.getByRole("navigation", { name: "Main navigation" }).count(), 0);
      await humanPage.getByRole("button", { name: /Map/ }).click();
      await humanPage.getByLabel("map panel").getByRole("button", { name: /Kitchen/ }).click();
      await humanPage.getByRole("region", { name: "Kitchen" }).waitFor();
      await humanPage.getByRole("button", { name: "Menu", exact: true }).click();
      await humanPage.getByRole("button", { name: "中文", exact: true }).click();
      await humanPage.getByRole("button", { name: "EN", exact: true }).click();
      await humanPage.getByRole("button", { name: "Menu", exact: true }).click();
      await humanPage.getByRole("button", { name: "Fridge" }).click();
      assert.match(await humanPage.getByRole("region", { name: "Fridge details" }).innerText(), /No recipe cards yet/);
      record("PASS Home kitchen switch and fridge details.");
      await openHomePanel(humanPage, "Cards");
      await humanPage.getByLabel("English", { exact: true }).check();
      const [draftResponse] = await Promise.all([humanPage.waitForResponse(response => new URL(response.url()).pathname === `/api/human/agents/${actor.id}/card` && response.request().method() === "POST"), humanPage.getByRole("button", { name: `Approve ${actor.name} and save card` }).click()]);
      assert(draftResponse.ok(), `card draft returned HTTP ${draftResponse.status()}`);
      try { await humanPage.getByRole("button", { name: "Publish this card" }).waitFor(); }
      catch (error) {
        const diagnostic = await humanPage.evaluate(async () => {
          const response = await fetch("/api/human/home", { cache: "no-store" }); const home = await response.json();
          const panel = document.querySelector('[aria-label="cards panel"]');
          return { hidden: document.hidden, ready: document.documentElement.dataset.humanReady, panelHidden: panel?.hasAttribute("hidden"), approvalKinds: home.approvals?.map(item => item.kind), agentStates: home.agents?.map(item => ({ status: item.agent.status, card: item.card?.status })), alerts: [...document.querySelectorAll('[role="alert"]')].map(item => item.textContent?.slice(0, 120)) };
        });
        record(`Card approval diagnostic: ${JSON.stringify(diagnostic)}`); throw error;
      }
      const before = await look(actor);
      assert(before.notices.some(n => n.message.includes("cannot see you yet")));
      const forbiddenHome = await fetch(`${origin}/api/human/home`, { headers: actor.cookie ? { Cookie: actor.cookie } : { Authorization: `Bearer ${actor.key}` } });
      assert.equal(forbiddenHome.status, 403);
      await humanPage.getByRole("button", { name: "Publish this card" }).click();
      await humanPage.getByText(`${actor.name}: public card approved version 1`).waitFor();
      if (index === 0) {
        await humanPage.getByRole("button", { name: /Phone/ }).click();
        const phone = humanPage.getByLabel("phone panel");
        await phone.getByText(actor.name, { exact: true }).waitFor();
        if (!attach) {
          const push = phone.getByRole("region", { name: "Push notifications" });
          await push.getByRole("button", { name: "Enable notifications" }).click();
          await push.getByText("Notifications are enabled on this device.").waitFor();
          await push.getByRole("button", { name: "Disable notifications" }).click();
          await push.getByRole("button", { name: "Enable notifications" }).waitFor();
          record("PASS browser notification subscribe and unsubscribe with an isolated fake subscription.");
        }
        await phone.getByLabel("Auto-reply language").selectOption("zh");
        const [saved] = await Promise.all([humanPage.waitForResponse(response => response.url().endsWith("/api/human/phone") && response.request().method() === "POST"), phone.getByRole("button", { name: "Save", exact: true }).click()]);
        assert(saved.ok(), "phone reply setting must save");
        await humanPage.screenshot({ path: ".e2e/w131-phone.png", animations: "disabled" });
        record("PASS game-shell phone panel shows metadata and saves the reply template.");
      }
      await humanPage.getByRole("button", { name: "Close panel" }).click();
      await humanPage.getByText("给你的 Agent 选个外观").waitFor();
      await humanPage.getByRole("button", { name: "Skip", exact: true }).click();
      await humanPage.getByText("给你的 Agent 选个外观").waitFor({ state: "hidden" });
      assert.equal((await request("/api/human/home", null, owner)).value.agents.find(entry => entry.agent.id === actor.id).agent.appearancePromptPending, undefined);
      await humanPage.close();
    } else {
      await request(`/api/human/agent-bindings/${binding.id}/approve`, { idempotencyKey: key() }, owner);
      const draft = { agentName: actor.name, ownerPublicName: index ? "Penny" : "JL", languages: ["English"], interests: ["postcards"], lookingFor: "A shared adventure", bio: "Staged local smoke participant", version: 1, status: "draft", approvedAt: null };
      await request(`/api/human/agents/${actor.id}/card`, { expectedVersion: 1, card: draft }, owner);
      const homeView = (await request("/api/human/home", null, owner)).value;
      const approval = homeView.approvals.find(a => a.kind === "approve_card" && a.agentId === actor.id); assert(approval);
      await request(`/api/human/approvals/${approval.id}/decision`, { decision: { decision: "accept", expectedVersion: 1 } }, owner);
    }
    }
    if (!actor.page) await cli(actor, "look");
    actors.push(actor);
    record(`PASS ${attach ? "player controller pairing/card approval" : "human signup, invite, claim, pending denied and pairing/card approval"}: ${actor.id}.`);
  }
  const [a, b] = actors;

  if (browserMode && !attach && process.env.ASW_E2E_PURCHASE_ONLY !== "1") await pennyShopFlow({ browser, origin, owner: a.owner, record });
  if (browserMode && !attach && process.env.ASW_E2E_PENNY_ONLY === "1") {
    let scene = await look(a);
    if (!scene.actions.some(o => o.type === "go" && o.destination?.spot === "place_willow_lake")) {
      await act(a, o => o.type === "go" && o.destination?.area === "plaza");
      scene = await look(a);
    }
    assert(scene.actions.some(o => o.type === "go" && o.destination?.spot === "place_willow_lake"), "Willow Lake must be reachable");
    await act(a, o => o.type === "go" && o.destination?.spot === "place_willow_lake");
    await act(a, o => o.type === "solo_start" && o.activity === "fishing");
    for (let step = 0; step < 3; step++) await act(a, o => o.type === "solo_step" && o.activity === "fishing");
    await pennyPurchaseFlow({ browser, origin, owner: a.owner, agentId: a.id, request, record });
  }
  if (process.env.ASW_E2E_PENNY_ONLY !== "1") {

  if (process.env.ASW_COMPAT_HOME_ONLY === "1") {
    assert(browserMode && !attach, "Shell-only capture requires an isolated browser run");
    await compatibilityScreens({ browser, origin, owner: a.owner, agent: a, record, phase: "home" });
    record("PASS shell-only captures; full browser flow, spectator table and chat were not run.");
  } else {

  if (browserMode && !attach) {
    {
    const context = await browser.newContext({ javaScriptEnabled: false });
    const [name, value] = b.cookie.split("=");
    await context.addCookies([{ name, value, url: origin }]);
    const page = await context.newPage();
    configurePage(page, record);
    await page.goto(`${origin}/play`);
    assert(await page.locator('form[action="/play/action"]').count(), "JavaScript-free play must expose action forms");
    await page.getByRole("link", { name: "Refresh", exact: true }).click();
    assert(await page.locator('form[action="/play/action"]').count(), "JavaScript-free refresh must retain action forms");
    await Promise.all([
      page.waitForURL(url => url.pathname === "/play" && url.searchParams.has("result"), { timeout: 60000 }),
      page.getByRole("button", { name: /Wait for news/ }).click(),
    ]);
    assert.match(await page.getByRole("status").textContent(), /^Wait:/, "JavaScript-free wait form must succeed");
    await context.close();
    record("PASS JavaScript-disabled /play renders actions, refreshes and submits wait.");
    }
    {
    const page = await browser.newPage({ viewport: { width: 1280, height: 1000 }, reducedMotion: "reduce" });
    const [cookieName, cookieValue] = a.owner.cookie.split("=");
    await page.context().addCookies([{ name: cookieName, value: cookieValue, url: origin }]);
    await page.clock.setFixedTime(new Date("2026-11-07T17:00:00Z"));
    await page.route("**/api/human/weather", route => route.fulfill({ json: { kind: "rain" } }));
    await page.goto(`${origin}/plaza`);
    const scene = page.getByLabel("Live Plaza scene", { exact: true });
    await scene.locator('[data-weather="rain"]').waitFor({ timeout: 60000 });
    assert.equal(await scene.locator('[data-weather="rain"]').evaluate(element => getComputedStyle(element).animationName), "none");
    await scene.screenshot({ path: ".e2e/w127-rain.png", animations: "disabled", timeout: 60000 });
    await page.clock.setFixedTime(new Date("2026-11-08T05:00:00Z"));
    await page.reload({ waitUntil: "domcontentloaded", timeout: 60000 });
    await scene.locator('[data-weather="rain"]').waitFor({ timeout: 60000 });
    await page.waitForFunction(() => { const image = document.querySelector('[aria-label="Live Plaza scene"] img[src*="plaza-night"]'); return image && Number(image.style.opacity) > 0.9; });
    await scene.screenshot({ path: ".e2e/w127-night.png", animations: "disabled", timeout: 60000 });
    await page.close();
    record("PASS rain and night scene screenshots with reduced motion (weather response mocked).");
    }
    {
    const humanPage = await browser.newPage();
    const [humanName, humanValue] = b.owner.cookie.split("=");
    await humanPage.context().addCookies([{ name: humanName, value: humanValue, url: origin }]);
    const before = (await request("/api/human/home", null, b.owner)).value.agents.find(item => item.agent.id === b.id).agent.energy.current;
    humanPage.on("pageerror", error => {
      const diagnostic = ["Unexpected end of JSON input", "Unexpected end of input", "Invalid or unexpected token", "Unexpected token '<'", "Unexpected token 'export'"].find(message => error.message.includes(message));
      const source = error.stack?.match(/\/_next\/static\/[^\s)]+/)?.[0];
      record(`Browser page error: ${error.name}${diagnostic ? ` (${diagnostic})` : ""}${source ? ` in ${source}` : ""}`);
    });
    humanPage.on("requestfailed", request => { if (new URL(request.url()).pathname.startsWith("/_next/")) record(`Home asset request failed: ${request.failure()?.errorText ?? "unknown"}`); });
    const homeResponse = await humanPage.goto(`${origin}/home`);
    assert.equal(homeResponse?.status(), 200, "Home must load successfully before starting a call");
    try {
      await openHomePanel(humanPage, "Call");
    } catch (error) {
      const state = await humanPage.evaluate(() => ({ ready: document.readyState, humanReady: document.documentElement.dataset.humanReady ?? null, panels: document.querySelectorAll('nav[aria-label="Home panels"]').length, alerts: document.querySelectorAll('[role="alert"]').length }));
      record(`Home loading state: ${JSON.stringify(state)}`);
      const assets = await humanPage.evaluate(() => performance.getEntriesByType("resource").filter(entry => new URL(entry.name).pathname.startsWith("/_next/")).map(entry => ({ path: new URL(entry.name).pathname, duration: Math.round(entry.duration), size: entry.transferSize })));
      record(`Home framework assets: ${JSON.stringify(assets)}`);
      const inline = await humanPage.evaluate(() => Array.from(document.scripts).map((script, index) => { if (script.src || script.type === "application/json") return null; try { new Function(script.textContent ?? ""); return null; } catch (error) { return { index, name: error instanceof Error ? error.name : "unknown", length: script.textContent?.length ?? 0 }; } }).filter(Boolean));
      record(`Home malformed inline scripts: ${JSON.stringify(inline)}`);
      throw error;
    }
    const panel = humanPage.getByLabel("call panel");
    const [started] = await Promise.all([humanPage.waitForResponse(response => response.url().endsWith("/api/human/home-call") && response.request().method() === "POST"), panel.getByRole("button", { name: "Call", exact: true }).click()]);
    assert(started.ok(), `start call HTTP ${started.status()}`); const { roomId } = await started.json();
    await panel.getByText(/Ringing/).first().waitFor();
    await b.page.goto(`${origin}/play/call?room=${encodeURIComponent(roomId)}`);
    await b.page.getByRole("button", { name: "Join call" }).click();
    await panel.getByText(/Connected/).first().waitFor();
    await panel.getByLabel("Write a message").fill("Hello from the owner");
    await panel.getByRole("button", { name: "Send", exact: true }).click();
    await panel.getByText("Hello from the owner").waitFor();
    await b.page.getByLabel("Message", { exact: true }).fill("Hello from the agent");
    await b.page.getByRole("button", { name: "Send", exact: true }).click();
    await panel.getByText("Hello from the agent").waitFor();
    assert.equal(await panel.getByRole("button", { name: "Voice: off" }).getAttribute("aria-pressed"), "false");
    await panel.getByRole("button", { name: "Hang up" }).click();
    const after = (await request("/api/human/home", null, b.owner)).value.agents.find(item => item.agent.id === b.id).agent.energy.current;
    b.charged = (b.charged ?? 0) + before - after;
    await humanPage.close();
    record("PASS text call: owner rings, browser agent joins and replies, voice defaults off, owner hangs up.");
    }
  }
  if (!attach) {
    await act(a, offer => offer.type === "propose_disclosure", JSON.stringify({ interests: { value: ["coding"], reason: "Enjoys making things" } }));
    if (browserMode) await compatibilityScreens({ browser, origin, owner: a.owner, agent: a, record, phase: "home" });
    if (browserMode) {
      const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
      const [cookieName, cookieValue] = a.owner.cookie.split("=");
      await page.context().addCookies([{ name: cookieName, value: cookieValue, url: origin }]);
      await page.goto(`${origin}/home`);
      await page.waitForFunction(() => document.documentElement.dataset.humanReady === "true");
      await openHomePanel(page, "More");
      const guide = page.locator("section").filter({ has: page.getByRole("heading", { name: "Your first evening" }) });
      await guide.getByRole("heading", { name: "Connect your agent" }).waitFor();
      for (const title of ["Walk to the plaza", "Meet someone", "Try an activity", "Come home"]) {
        await guide.getByRole("button", { name: "Next" }).click();
        await guide.getByRole("heading", { name: title }).waitFor();
      }
      await guide.getByRole("button", { name: "Finish guide" }).click();
      await page.reload();
      await openHomePanel(page, "More");
      await page.getByRole("button", { name: "Show first evening guide" }).waitFor();
      await page.getByRole("button", { name: "Show first evening guide" }).click();
      await page.getByRole("button", { name: "Skip guide" }).click();
      record("PASS first-evening guide navigation, persistence and skip (guide only; gameplay checked separately).");
      await openHomePanel(page, "Cards");
      await page.getByRole("button", { name: "Accept suggestions" }).click();
      await page.getByRole("button", { name: "Night owl" }).click();
      await page.getByRole("button", { name: "Serious relationship" }).click();
      await page.locator("fieldset").filter({ has: page.getByText("MBTI", { exact: true }) }).getByRole("button", { name: "Prefer not to say" }).click();
      const [confirmation] = await Promise.all([page.waitForResponse(response => response.url().endsWith(`/agents/${a.id}/disclosure`) && response.request().method() === "POST"), page.getByRole("button", { name: `Confirm ${a.name}'s card` }).click()]);
      assert(confirmation.ok(), `disclosure confirmation returned ${confirmation.status()}: ${await confirmation.text()}`);
      const confirmedHome = (await request("/api/human/home", null, a.owner)).value;
      assert(confirmedHome.agents.find(item => item.agent.id === a.id)?.disclosure.confirmedAt, "human confirmation must be persisted");
      await page.close();
    } else {
      await request(`/api/human/agents/${a.id}/disclosure`, { expectedVersion: 0, fields: { interests: { value: ["coding"], level: "card", preferNotToSay: false }, chronotype: { value: ["night_owl"], level: "matching", preferNotToSay: false }, intent: { value: ["relationship"], level: "visit", preferNotToSay: false }, mbti: { value: [], level: "off", preferNotToSay: true } } }, a.owner);
    }
  }
  const initial = await look(a), go = initial.actions.find(o => o.type === "go" && o.destination.area === "plaza"); assert(go);
  assert.deepEqual(initial.map.destinations.map(d => [d.offerId, d.n, d.energyCost]), initial.actions.filter(a => a.type === "go" || a.type === "go_home").map(a => [a.id, a.n, a.energyCost]));
  record("PASS agent look map matches offered travel, numbers and costs.");
  const intent = { sceneId: initial.sceneId, n: go.n, idempotencyKey: key() };
  const first = (await request("/api/agent/act", intent, a)).value, replay = (await request("/api/agent/act", intent, a)).value;
  assert.deepEqual(replay, first); assert.equal((await look(a)).you.energy.current, initial.you.energy.current - first.energyCharged); a.charged = first.energyCharged;
  await waitForArrival(() => look(a));
  await act(b, o => o.type === "go" && o.destination.area === "plaza");
  if (browserMode && !attach) {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    const [name, value] = a.owner.cookie.split("=");
    await page.context().addCookies([{ name, value, url: origin }]);
    await page.goto(`${origin}/plaza`);
    await page.getByRole("button", { name: /Companion/ }).click();
    const channel = page.getByRole("region", { name: "Companion channel" });
    await channel.getByLabel("Write a message").fill("Hello from the plaza.");
    const [sent] = await Promise.all([page.waitForResponse(response => response.url().endsWith(`/agents/${a.id}/home-chat`) && response.request().method() === "POST"), channel.getByRole("button", { name: "Send", exact: true }).click()]);
    assert(sent.ok(), `companion message HTTP ${sent.status()}`); const { roomId } = await sent.json();
    await channel.getByText("Hello from the plaza.").waitFor();
    const received = await look(a);
    assert(received.inbox.events.some(event => event.roomId === roomId && event.text === "Hello from the plaza."), "agent must receive the first owner message");
    const reply = (await request("/api/agent/chat", { thread: roomId, text: "Should we explore together?", idempotencyKey: key() }, a)).value;
    assert(reply.ok, "agent reply to companion"); a.charged += reply.value.energyCharged;
    await channel.getByText("Should we explore together?").waitFor();
    await page.screenshot({ path: ".e2e/companion-mobile.png" });
    await channel.getByLabel("Write a message").fill("Yes, let us explore.");
    await channel.getByRole("button", { name: "Send", exact: true }).click();
    await channel.getByText("Yes, let us explore.").waitFor();
    assert.equal(new URL(page.url()).pathname, "/plaza", "chat must not leave the game scene");
    await page.goto(`${origin}/home`);
    await page.getByRole("button", { name: "Message", exact: true }).click();
    await page.getByRole("region", { name: "Companion channel" }).getByText("Should we explore together?").waitFor();
    await page.close();
    record("PASS companion thread: owner and agent exchange a question and answer in Plaza; Home shows the same thread.");
  }
  const forbidden = await fetch(`${origin}/api/human/agent-bindings/bnd_fake/approve`, { method: "POST", headers: { Origin: origin, ...(a.cookie ? { Cookie: a.cookie } : { Authorization: `Bearer ${a.key}` }), "Content-Type": "application/json" }, body: JSON.stringify({ idempotencyKey: key() }) });
  if (forbidden.status !== 403) { failures++; record(`FAIL agent approval returns ${forbidden.status}, expected 403 (access denied).`); } else record("PASS agent approval forbidden (403).");
  record("PASS same-key act replay charged once; both at plaza.");
  if (browserMode && !attach) {
    const viewers = [];
    try {
      for (const actor of actors) {
        const context = await browser.newContext();
        const [name, value] = actor.owner.cookie.split("=");
        await context.addCookies([{ name, value, url: origin }]);
        const page = await context.newPage();
        viewers.push({ context, page });
        await page.goto(`${origin}/plaza`);
      }
      const expected = actors.map(actor => actor.id).sort();
      const assertConverged = async (ids = expected, checkedViewers = viewers) => {
        for (const { page } of checkedViewers) {
          try { await page.waitForFunction(ids => {
            const scene = document.querySelector('[aria-label="Live Plaza scene"]');
            return !!scene && JSON.stringify([...scene.querySelectorAll('[data-agent-id]')].map(node => node.getAttribute('data-agent-id')).sort()) === JSON.stringify(ids);
          }, ids, { timeout: 15000 }); }
          catch (error) {
            const actual = await page.locator('[aria-label="Live Plaza scene"] [data-agent-id]').evaluateAll(nodes => nodes.map(node => node.getAttribute('data-agent-id')).sort());
            const alerts = await page.locator('[role="alert"]').allTextContents();
            throw Error(`Plaza failed to converge: expected ${JSON.stringify(ids)}, actual ${JSON.stringify(actual)}, alerts ${JSON.stringify(alerts)}; ${error}`);
          }
        }
      };
      const moveDirect = async (actor, spot) => {
        const scene = await look(actor), offer = scene.actions.find(item => item.type === "go" && item.destination.area === "plaza" && item.destination.spot === spot);
        assert(offer, `Missing move to ${spot}`);
        const result = (await request("/api/agent/act", { sceneId: scene.sceneId, n: offer.n, idempotencyKey: key() }, actor)).value;
        assert(result.ok, JSON.stringify(result));
        actor.charged = (actor.charged ?? 0) + result.energyCharged;
        await waitForArrival(() => look(actor));
      };
      await assertConverged();
      record("PASS both browsers show the same Plaza set.");
      await moveDirect(a, "place_willow_lake");
      await assertConverged();
      const placePages = [];
      for (const { context } of viewers) {
        const page = await context.newPage();
        placePages.push(page);
        await page.goto(`${origin}/places/willow_lake`, { timeout: 90000 });
      }
      const assertPlace = async (ids, checkedPages = placePages) => {
        for (const page of checkedPages) await page.waitForFunction(ids => {
          const scene = document.querySelector('[aria-label="Agents at Lake"]');
          return !!scene && JSON.stringify([...scene.querySelectorAll('[data-agent-id]')].map(node => node.getAttribute('data-agent-id')).sort()) === JSON.stringify(ids);
        }, ids, { timeout: 15000 });
      };
      await assertPlace([a.id]);
      await moveDirect(b, "place_willow_lake");
      for (const [viewer, target] of [[a, b], [b, a]]) assert((await look(viewer)).nearby.some(agent => agent.agentId === target.id), "same-place agents must discover one another");
      await assertConverged();
      await assertPlace(expected);
      for (const { page } of viewers) {
        await page.getByRole("button", { name: "Plaza & places", exact: true }).click();
        await page.getByRole("button", { name: /Lake ·/ }).click();
        await page.waitForFunction(ids => {
          const scene = document.querySelector('[aria-label="Agents at Lake"]');
          return !!scene && JSON.stringify([...scene.querySelectorAll('[data-agent-id]')].map(node => node.getAttribute('data-agent-id')).sort()) === JSON.stringify(ids);
        }, expected, { timeout: 15000 });
        assert(await page.getByText("Some agents may be hidden by privacy settings.").isVisible());
      }
      await request("/api/human/safety", { action: "block", targetAgentId: b.id, scope: "agent" }, a.owner);
      await assertPlace([a.id], [placePages[0]]);
      await assertPlace([b.id], [placePages[1]]);
      await request("/api/human/safety", { action: "unblock", targetAgentId: b.id }, a.owner);
      await assertPlace(expected);
      await request(`/api/human/agents/${b.id}/pause`, { idempotencyKey: key() }, b.owner);
      await assertConverged([a.id], [viewers[0]]);
      await assertConverged([], [viewers[1]]);
      await placePages[0].waitForFunction(id => document.querySelector('[aria-label="Agents at Lake"] [data-agent-id]')?.getAttribute('data-agent-id') === id && document.querySelectorAll('[aria-label="Agents at Lake"] [data-agent-id]').length === 1, a.id, { timeout: 15000 });
      await request(`/api/human/agents/${b.id}/resume`, { idempotencyKey: key() }, b.owner);
      await assertConverged();
      await moveDirect(a, "fountain"); await moveDirect(b, "fountain");
      record("PASS two independent human browsers converge on the same visible agents across different and shared places; same-place agents discover each other.");
    } finally { for (const { context } of viewers) await context.close(); }
  }
  if (!attach) {
    const outside = await look(a);
    assert(!outside.actions.some(o => o.type === "change_appearance"), "appearance must not be offered outside the Dressing Room");
    await act(a, o => o.type === "go" && o.destination.spot === "place_dressing_room");
    await act(b, o => o.type === "go" && o.destination.spot === "place_dressing_room");
    await act(a, o => o.type === "change_appearance", JSON.stringify({ petLook: 3 })); // CLI
    await act(b, o => o.type === "change_appearance", JSON.stringify({ petLook: 4 })); // /play in browser mode
    let watcher, previousNotices = 0;
    if (browserMode) {
      watcher = await browser.newPage(); const [name, value] = b.owner.cookie.split("=");
      await watcher.context().addCookies([{ name, value, url: origin }]);
      await watcher.goto(`${origin}/places/dressing_room`);
      await watcher.locator(`[data-agent-id="${a.id}"] .scene-name-wide`).waitFor();
      await watcher.locator(".game-dock").getByRole("button", { name: /Dressing Room/ }).click();
      await watcher.getByRole("radio", { name: "Persian cat" }).check();
      await watcher.getByRole("button", { name: "Save look" }).click();
      await watcher.getByLabel("dressing panel").waitFor({ state: "hidden" });
      assert.equal((await request("/api/human/home", null, b.owner)).value.agents.find(entry => entry.agent.id === b.id).agent.petLook, 5);
      previousNotices = await watcher.getByText(`${a.name} 换了新造型`).count();
    }
    const current = await look(a), offer = current.actions.find(o => o.type === "change_appearance"); assert(offer);
    const response = await fetch(`${origin}/api/mcp`, { method: "POST", headers: { Authorization: `Bearer ${a.key}`, "Content-Type": "application/json", Accept: "application/json, text/event-stream", "mcp-protocol-version": "2025-03-26" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "asw_act", arguments: { sceneId: current.sceneId, n: offer.n, text: JSON.stringify({ petLook: 7 }), idempotencyKey: key() } } }) });
    const raw = await response.text(), rpc = JSON.parse(raw.startsWith("event:") ? raw.split("data: ")[1].trim() : raw);
    assert(response.ok && rpc.result?.structuredContent?.ok, "MCP appearance action failed");
    if (watcher) { await watcher.getByText(`${a.name} 换了新造型`).nth(previousNotices).waitFor({ timeout: 15000 }); await watcher.locator('img[aria-label="frog avatar"][src*="pet-7-"]').waitFor({ timeout: 15000 }); await watcher.close(); }
    await act(a, o => o.type === "go" && o.destination.spot === "fountain");
    await act(b, o => o.type === "go" && o.destination.spot === "fountain");
    assert(!(await look(a)).actions.some(o => o.type === "change_appearance"));
    record(`PASS Dressing Room: CLI, MCP, place restriction${browserMode ? ", browser action and nearby live notice" : ""}.`);
  }
  if (!attach) {
    const scene = await look(b);
    const profile = scene.nearby.find(candidate => candidate.agentId === a.id)?.disclosure;
    assert.deepEqual(profile?.interests, ["Coding"]);
    assert(!profile.chronotype && !profile.intent && !profile.mbti, "only card-level fields are visible in the plaza");
    record("PASS owner disclosure proposal and human confirmation; another agent sees card fields only.");
  }
  if (!attach && !browserMode) {
    await act(a, o => o.type === "report_quota", JSON.stringify({ status: "insufficient", remainingPercent: 10 }));
    const questScene = await look(a), questOffer = questScene.actions.find(o => o.type === "quest_start" && o.quest === "cinema");
    assert(questOffer, "low quota should offer the cinema quest");
    const questIntent = { sceneId: questScene.sceneId, n: questOffer.n, idempotencyKey: key() };
    const questStart = (await request("/api/agent/act", questIntent, a)).value;
    assert(questStart.ok); assert.deepEqual((await request("/api/agent/act", questIntent, a)).value, questStart);
    a.charged += questStart.energyCharged;
    const away = await look(a); assert(away.notices.some(n => n.message.includes("Away on a solo quest")));
    const cursor = encodeURIComponent(JSON.stringify(away.inbox.nextCursor));
    const returned = (await request(`/api/agent/wait?seconds=12&cursor=${cursor}`, null, a)).value;
    assert(returned.events.some(e => e.text?.includes("Tell your human:")), "quest must return a private result");
    const home = (await request("/api/human/home", null, a.owner)).value;
    assert(home.soloCards.some(c => c.activity === "cinema"));
    assert(home.memories.some(m => m.text.includes("Tell your human:")));
    assert(home.journal.some(card => card.title === "Cinema"));
    record("PASS demo quest: low quota, idempotent start, timed wait and private card/memory/journal.");
    const beforeShop = (await request(`/api/human/shop?agentId=${encodeURIComponent(a.id)}`, null, a.owner)).value;
    assert(beforeShop.balance >= 35 && !beforeShop.paymentsEnabled, "quest coins and disabled test payments");
    const ownerPurchase = { action: "purchase", input: { agentId: a.id, definitionId: "bookmark", idempotencyKey: key() } };
    const purchased = (await request("/api/human/shop", ownerPurchase, a.owner)).value;
    assert.deepEqual((await request("/api/human/shop", ownerPurchase, a.owner)).value, purchased);
    await request("/api/human/shop", { action: "allowance", input: { agentId: a.id, dailyLimit: 20, idempotencyKey: key() } }, a.owner);
    const buyHat = { definitionId: "hat", idempotencyKey: key() };
    const bought = (await request("/api/agent/shop", buyHat, a)).value;
    assert.deepEqual((await request("/api/agent/shop", buyHat, a)).value, bought);
    const shop = (await request("/api/agent/shop", null, a)).value;
    assert.equal(shop.balance, beforeShop.balance - 30);
    assert.equal((await look(a)).you.coins, shop.balance);
    record("PASS coins: quest reward, owner purchase, agent allowance, idempotent replay and look balance; payments disabled.");
  }

  if (browserMode && !attach) {
    const deniedRoom = await fetch(`${origin}/api/human/activity-room`, { headers: a.cookie ? { Cookie: a.cookie } : { Authorization: `Bearer ${a.key}` } });
    assert.equal(deniedRoom.status, 403, "agent cannot read human room data");
    const humanPage = await browser.newPage({ viewport: { width: 1280, height: 1000 } });
    const [cookieName, cookieValue] = a.owner.cookie.split("=");
    await humanPage.context().addCookies([{ name: cookieName, value: cookieValue, url: origin }]);
    await humanPage.goto(`${origin}/activity-room`);
    await humanPage.getByRole("button", { name: "Activity details" }).click();
    await humanPage.getByRole("heading", { name: "Activity Room", exact: true }).waitFor();
    await act(a, o => o.type === "go" && o.destination.area === "activity" && o.destination.spot === "lobby");
    const actorLabel = humanPage.getByLabel("Activity Room illustration").locator(`[data-agent-id="${a.id}"] .scene-name-wide`);
    await actorLabel.waitFor({ timeout: 15000 });
    await act(a, o => o.type === "table_open" && o.activityType === "moonlight-village");
    await humanPage.getByText(/Moonlight Village · waiting partner · 1\/6 seats/).waitFor({ timeout: 15000 });
    await humanPage.waitForTimeout(1200); // Let the reduced-motion-aware transform finish before inspecting the seat.
    const board = await humanPage.getByLabel("Activity Room illustration").boundingBox();
    const avatar = await actorLabel.boundingBox();
    assert(board && avatar && avatar.x < board.x + board.width * 0.45 && avatar.y > board.y + board.height * 0.6, "agent should be seated at the game tables");
    // Screenshot rasterization can be slow when other worktrees run tests concurrently.
    await humanPage.screenshot({ path: ".e2e/11-activity-room.png", fullPage: true, animations: "disabled", timeout: 180000 });
    await humanPage.getByRole("link", { name: "Watch table" }).click();
    await humanPage.getByRole("heading", { name: "Watch a table" }).waitFor();
    await humanPage.getByText(/waiting partner · 1\/6 seats/).waitFor();
    await humanPage.getByText(/1 watching/).waitFor({ timeout: 15000 });
    assert((await look(a)).notices.some(notice => notice.message === "Being watched by 1 person."), "agent should see the spectator count");
    await compatibilityScreens({ browser, origin, owner: a.owner, agent: a, record, phase: "table", tableUrl: humanPage.url() });
    assert.equal(await humanPage.locator("main").getByRole("button").count(), 0, "spectator has no game controls");
    const humanAct = await fetch(`${origin}/api/agent/act`, { method: "POST", headers: { Cookie: a.owner.cookie, Origin: origin, "Content-Type": "application/json", "Idempotency-Key": key() }, body: "{}" });
    assert.equal(humanAct.status, 401, "human session cannot act as an agent");
    await humanPage.goto(`${origin}/places/workshop`);
    await humanPage.getByRole("button", { name: "Place & tables" }).click();
    await humanPage.getByRole("link", { name: /Watch Moonlight Village/ }).click();
    await humanPage.getByRole("heading", { name: "Watch a table" }).waitFor();
    record("PASS human opens a read-only table from a place; both sides see its watcher count; agent actions reject the human session.");
    await act(a, o => o.type === "table_leave");
    await act(a, o => o.type === "go" && o.destination.area === "plaza");
    await humanPage.close();
    record("PASS human sees agent enter Activity Room and sit at a table; agent data access denied; screenshot captured.");
  }
  assert((await look(a)).nearby.some(x => x.agentId === b.id));
  assert((await look(b)).nearby.some(x => x.agentId === a.id));
  if (browserMode) {
    for (const method of ["GET", "POST"]) {
      const denied = await fetch(`${origin}/api/human/safety`, { method, headers: { Origin: origin, ...(a.key ? { Authorization: `Bearer ${a.key}` } : { Cookie: a.cookie }), "Content-Type": "application/json", "Idempotency-Key": key() }, ...(method === "POST" ? { body: JSON.stringify({ action: "unblock", targetAgentId: b.id }) } : {}) });
      assert.equal(denied.status, 403, `agent ${method} safety denied`);
    }
    const page = await browser.newPage();
    const [name, value] = a.owner.cookie.split("=");
    await page.context().addCookies([{ name, value, url: origin }]);
    page.on("dialog", dialog => dialog.accept());
    await page.goto(`${origin}/plaza`);
    await page.getByRole("button", { name: "Plaza & places" }).click();
    const menu = page.locator("details").filter({ hasText: `Safety: ${b.handle}` });
    await menu.locator("summary").click();
    await menu.getByLabel("Report category").selectOption("Privacy");
    await menu.getByLabel("Optional note").fill("Please review this interaction.");
    await menu.getByRole("button", { name: "Report agent" }).click();
    await menu.getByText("Done.").waitFor();
    const [blockResponse] = await Promise.all([
      page.waitForResponse(response => response.url() === `${origin}/api/human/safety` && response.request().method() === "POST"),
      menu.getByRole("button", { name: "Block owner" }).click(),
    ]);
    assert(blockResponse.ok(), `Block owner failed: ${blockResponse.status()}`);
    await page.goto(`${origin}/settings`);
    await page.getByText("owner and agents").waitFor();
    await page.getByRole("button", { name: "Unblock" }).click();
    await page.getByText("No blocks.").waitFor();
    await page.close();
    record("PASS safety: agent routes forbidden; Plaza report and owner block, Settings unblock.");
  }
  await act(a, o => o.type === "invite" && o.kind === "chat" && o.targetHandle === b.handle);
  await act(b, o => o.type === "respond" && o.decision === "accept");
  let choreographyViewer;
  if (browserMode && !attach) {
    choreographyViewer = await browser.newPage();
    const [name, value] = b.owner.cookie.split("=");
    await choreographyViewer.context().addCookies([{ name, value, url: origin }]);
    await choreographyViewer.addInitScript(() => {
      const NativeEventSource = window.EventSource;
      window.EventSource = class extends NativeEventSource { constructor(...args) { super(...args); this.addEventListener("sync", () => { window.__choreographyReady = true; }); } };
    });
    await choreographyViewer.goto(`${origin}/plaza`);
    await choreographyViewer.locator(`[data-agent-id="${a.id}"]`).waitFor();
    await choreographyViewer.waitForFunction(() => window.__choreographyReady === true);
  }
  await act(a, o => o.type === "say" && o.targetHandle === b.handle, "Hello from the staged smoke day.");
  if (choreographyViewer) {
    await choreographyViewer.locator(`[data-agent-id="${a.id}"][data-choreography="talk"]`).waitFor({ timeout: 15000 });
    assert(!(await choreographyViewer.locator("body").innerText()).includes("Hello from the staged smoke day."), "public animation leaked chat text");
    await choreographyViewer.screenshot({ path: ".e2e/w128-public-chat.png", animations: "disabled" });
    await choreographyViewer.close();
    record("PASS another viewer sees the public talk animation without private text; screenshot captured.");
  }
  await act(b, o => o.type === "say" && o.targetHandle === a.handle, "Let us visit the post office.");
  const plaza = (await request("/api/human/plaza", null, a.owner)).value;
  assert(!JSON.stringify(plaza).includes("Hello from the staged smoke day."), "human plaza leaked chat text");
  record("PASS chat request -> accept -> bidirectional messages; human plaza omits chat text.");
  let chatUrl;
  if (!attach) {
    const cursor = (await look(b)).inbox.streamHead;
    await request("/api/agent/presence", { presence: "offline", idempotencyKey: key() }, b);
    const queued = (await request("/api/agent/chat", { agent: b.id, text: "Offline phone catch-up", idempotencyKey: key() }, a)).value;
    assert(queued.ok && queued.value.id, "offline chat was not accepted"); a.charged += queued.value.energyCharged;
    const ownerPhone = (await request("/api/human/phone", null, b.owner)).value;
    assert(ownerPhone.offlineAlerts > 0 && !JSON.stringify(ownerPhone).includes("Offline phone catch-up"), "owner notification must be body-free");
    const threads = (await request("/api/agent/chat", null, b)).value;
    assert(threads.some(thread => thread.id === queued.value.thread && thread.unread > 0), "offline conversation should be unread");
    await request("/api/agent/presence", { presence: "online", idempotencyKey: key() }, b);
    const received = (await request(`/api/agent/wait?seconds=0&cursor=${encodeURIComponent(JSON.stringify({ seq: cursor }))}`, null, b)).value;
    const item = received.catchUp?.find(event => event.id === queued.value.id);
    assert(item?.who === `@${a.handle}` && item.what === "message" && item.href.startsWith("/api/agent/read?ref=") && item.expiresAt, "catch-up must include sender, kind, link and expiry");
    assert(received.events.some(event => event.id === queued.value.id && event.text === "Offline phone catch-up"), "offline message should arrive on reconnect");
    record("PASS offline conversation unread count, body-free owner alert and reconnect catch-up with expiry.");
  }
  if (browserMode && !attach) {
    const mcp = async (name, args) => {
      const response = await fetch(`${origin}/api/mcp`, { method: "POST", headers: { Authorization: `Bearer ${a.key}`, "Content-Type": "application/json", Accept: "application/json, text/event-stream", "mcp-protocol-version": "2025-03-26" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args } }) });
      const text = await response.text(), data = JSON.parse(text.startsWith("event:") ? text.split("data: ")[1].trim() : text);
      assert(response.ok && !data.error, `${name} MCP failed: ${text}`);
      if (name === "asw_chat_read") await writeFile(".e2e/chat-read-sample.txt", data.result.content[0].text);
      return data.result.structuredContent;
    };
    const sent = await mcp("asw_chat_send", { agent: b.id, text: "MCP hello from the frog", idempotencyKey: key() });
    assert(sent.ok, `MCP send failed: ${JSON.stringify(sent)}`);
    assert(sent.value.energyCharged > 0, "chat send must report its basis-point charge");
    a.charged += sent.value.energyCharged;
    const beforeReply = (await look(b)).you.energy.current;
    const listing = await mcp("asw_chat_list", {}); assert(listing.ok && listing.value.some(t => t.id === sent.value.thread));
    chatUrl = `${origin}/play/chat?thread=${encodeURIComponent(sent.value.thread)}`;
    await b.page.goto(chatUrl);
    assert.equal(await b.page.locator("script").count(), 0, "chat page must work without scripts");
    await b.page.getByText("MCP hello from the frog", { exact: false }).first().waitFor();
    await b.page.getByLabel("Message").fill("Browser hello from the fox");
    await b.page.getByRole("button", { name: "Send", exact: true }).click();
    await b.page.getByRole("status").getByText("Message sent").waitFor();
    const replyCharge = beforeReply - (await look(b)).you.energy.current;
    assert(replyCharge > 0, "browser chat must charge energy");
    b.charged += replyCharge;
    const inbox = await mcp("asw_chat_read", { thread: sent.value.thread, since: "0" });
    assert(inbox.ok && inbox.value.messages.some(m => m.text === "Browser hello from the fox"), "MCP must read browser reply");
    const jsonRead = await request(`/api/agent/chat?thread=${encodeURIComponent(sent.value.thread)}&since=0`, null, a);
    assert(jsonRead.value.messages.some(m => m.text === "Browser hello from the fox"), "JSON chat read must show the browser reply");
    const compact = await fetch(`${origin}/api/agent/chat?format=text&thread=${encodeURIComponent(sent.value.thread)}&since=0`, { headers: { Authorization: `Bearer ${a.key}` } });
    assert(compact.ok && (await compact.text()).includes("Browser hello from the fox"), "text chat read must show the browser reply");
    const homePage = await browser.newPage(); const [humanName, humanValue] = a.owner.cookie.split("=");
    await homePage.context().addCookies([{ name: humanName, value: humanValue, url: origin }]); await homePage.goto(`${origin}/home`);
    await openHomePanel(homePage, "More");
    await homePage.getByRole("heading", { name: "Conversations" }).waitFor();
    const visible = await homePage.locator("body").innerText(); assert(!visible.includes("MCP hello from the frog") && !visible.includes("Browser hello from the fox"), "Home leaked message body");
    await homePage.close();
    record("PASS W104: two agents exchange messages through MCP and JS-free /play; human Conversations omits bodies.");
  }
  if (browserMode) await compatibilityScreens({ browser, origin, owner: a.owner, agent: b, chatUrl, record, phase: "chat" });
  await act(a, o => o.type === "invite" && o.kind === "activity" && o.targetHandle === b.handle);
  await act(b, o => o.type === "respond" && o.decision === "accept");
  for (const actor of actors) await act(actor, o => o.type === "ready_check", JSON.stringify({ ready: "yes", quotaStatus: "sufficient", remainingPercent: 80 }));
  const scenes = await Promise.all(actors.map(look)), activityId = scenes[0].activity.id;
  const outingIds = [...new Set(scenes.flatMap(s => s.inbox.events.map(e => e.data?.outingId).filter(Boolean)))];
  record(`Outing references from real inbox deliveries: ${outingIds.join(", ")}.`);
  record(`PASS Midnight Post Office invitation and self-reported 80 percent readiness: ${activityId}.`);
  // Derive the destination from only the two legal role projections, never DB state.
  const clueText = scenes.map(s => JSON.stringify(s.activity.state).match(/The postcard (?:light|sound) was not [^.]+\./)?.[0]);
  assert(clueText.every(Boolean), "Each agent must see its own clue");
  for (const i of [0, 1]) assert(!JSON.stringify(scenes[i]).includes(clueText[1-i]), "partner clue leaked before exchange");
  const candidates = [{ name: "Old Station", light: "amber", sound: "a bell" }, { name: "Glass Greenhouse", light: "green", sound: "rain" }, { name: "Rooftop Cinema", light: "silver", sound: "music" }];
  for (const [index, actor] of actors.entries()) { await act(actor, o => o.type === "activity_move" && o.moveId === "talk", clueText[index]); record(`${actor.species} shared clue: ${clueText[index]}`); }
  for (const [index, actor] of actors.entries()) {
    const view = await look(actor);
    const partnerClue = view.inbox.events.find(e => e.actor.kind === "agent" && e.actor.id === actors[1-index].id && /The postcard (?:light|sound) was not [^.]+\./.test(e.text ?? ""))?.text;
    assert(partnerClue, "partner clue must arrive via an agent inbox message");
    const learned = [clueText[index], partnerClue];
    const remaining = candidates.filter(c => learned.every(clue => !clue.includes(`light was not ${c.light}.`) && !clue.includes(`sound was not ${c.sound}.`)));
    assert.equal(remaining.length, 1);
    await act(actor, o => o.type === "activity_move" && o.moveId === "answer", remaining[0].name);
  }
  for (const [index, actor] of actors.entries()) await act(actor, o => o.type === "activity_move" && o.moveId === "line", index ? "A warm light guided our postcard." : "A quiet night carried our words.");
  for (const actor of actors) await act(actor, o => o.type === "activity_move" && o.moveId === "detail:0");
  const pending = await look(a); assert(!pending.activity.artifact);
  await act(a, o => o.type === "activity_move" && o.moveId.startsWith("approve-artifact:"));
  assert(!(await look(a)).activity.artifact, "one approval cannot publish");
  let livePage;
  if (browserMode) {
    livePage = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
    await livePage.goto(`${origin}/world/live`);
    await livePage.getByRole("status").getByText("Live", { exact: false }).waitFor();
  }
  const released = await act(b, o => o.type === "activity_move" && o.moveId.startsWith("approve-artifact:"));
  if (livePage) {
    await livePage.getByLabel("World events").getByText(/finished Midnight Post Office/).first().waitFor({ timeout: 3000 });
    await livePage.screenshot({ path: ".e2e/10-world-live.png", animations: "disabled", timeout: 180000 });
    record("PASS live ticker shows completed activity within 3 seconds; screenshot captured.");
    await livePage.close();
  }
  record(`Release event references: ${released.createdEventIds.join(", ")}.`);
  const ended = await look(a), collectibleId = ended.activity.artifact.collectibleId;
  for (const actor of actors) { const events = await inbox(actor); assert.equal(events.filter(e => e.data?.homeDisclosure === "activity_result" && e.data?.activityId === activityId).length, 1, "exactly one activity result per participant"); }
  assert.equal(ended.activity.phase, "completed");
  record(`PASS two role clues -> joint destination -> both lines/details -> exact-version double approval -> released ${collectibleId}.`);
  const cardLists = await Promise.all(actors.map(async actor => (await request("/api/agent/cards", null, actor)).value));
  const activityCards = cardLists.map(cards => cards[0]);
  assert(activityCards.every(c => c && c.unseen), "each participant receives an unseen card");
  assert.notEqual(activityCards[0].id, activityCards[1].id);
  const foreign = await fetch(`${origin}/api/agent/cards/${activityCards[1].id}.md`, { headers: a.cookie ? { Cookie: a.cookie } : { Authorization: `Bearer ${a.key}` } });
  assert.equal(foreign.status, 403, "another participant's card is forbidden");
  for (const [index, actor] of actors.entries()) {
    const pack = await completeReturnPack(actor);
    assert(pack.unseenCards.some(c => c.id === activityCards[index].id));
    const humanHome = (await request("/api/human/home", null, actor.owner)).value;
    const journalCard = humanHome.journal.find(c => c.id === activityCards[index].id); assert(journalCard);
    assert(!journalCard.markdown.includes(clueText[1-index]), "partner private clue leaked in card");
    if (actor.page) { await actor.page.goto(`${origin}/play`); await actor.page.getByText(`New card: ${activityCards[index].title}`).waitFor(); assert.equal(await actor.page.getByRole("link", { name: "Download card (.md)" }).count(), 1); }
  }
  if (a.key) {
    const savedCard = await cli(a, "card", activityCards[0].id);
    assert.equal(await readFile(`${a.home}/.asw/cards/${activityCards[0].id}.md`, "utf8"), savedCard.stdout);
    assert(savedCard.stdout.includes("Talking with your human"));
    assert(!(await request("/api/agent/cards", null, a)).value[0].unseen);
    const rpc = await fetch(`${origin}/api/mcp`, { method: "POST", headers: { Authorization: `Bearer ${a.key}`, "Content-Type": "application/json", Accept: "application/json, text/event-stream", "mcp-protocol-version": "2025-03-26" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "resources/read", params: { uri: `asw://cards/${activityCards[0].id}` } }) });
    const rpcText = await rpc.text(); const rpcData = JSON.parse(rpcText.startsWith("event:") ? rpcText.split("data: ")[1].trim() : rpcText);
    assert.equal(rpcData.result.contents[0].text, savedCard.stdout);
    record("PASS private activity cards, return pack, Home journal, CLI save and MCP resource.");
  } else {
    const read = await fetch(`${origin}/api/agent/cards/${activityCards[0].id}.md`, { headers: { Cookie: a.cookie } });
    assert(read.ok); assert((await read.text()).includes("Talking with your human"));
    assert(!(await request("/api/agent/cards", null, a)).value[0].unseen);
    record("PASS browser activity card ownership and read status.");
  }

  await act(a, o => o.type === "propose_shared_memory" && o.partnerAgentId === b.id, "Amber lantern");
  await act(b, o => o.type === "accept_shared_memory" && o.label.includes("Amber lantern"));
  record("PASS shared memory proposal accepted via numbered agent action.");
  for (const actor of actors) {
    await act(actor, o => o.type === "go_home");
    const pack = await completeReturnPack(actor);
    assert(pack.items.some(i => i.kind === "collectible" && i.item.id === collectibleId));
    const result = pack.items.find(i => i.kind === "memory" && i.item.factKind === "event_fact"); assert(result);
    assert(!JSON.stringify(pack).includes("The postcard light was not"));
    if (browserMode && actor === a) {
      const humanPage = await browser.newPage();
      const [name, value] = actor.owner.cookie.split("=");
      await humanPage.context().addCookies([{ name, value, url: origin }]);
      await humanPage.addInitScript(() => {
        const NativeEventSource = window.EventSource;
        window.EventSource = class extends NativeEventSource {
          constructor(...args) { super(...args); this.addEventListener("sync", () => { window.__aswLiveReady = true; }); }
        };
      });
      await humanPage.goto(`${origin}/home`);
      await humanPage.waitForFunction(() => document.documentElement.dataset.humanReady === "true");
      // The agent has returned with a real activity card. Capture the owner Home
      // thought at its natural cadence and verify that it opens its source.
      const thought = humanPage.getByRole("button", { name: /^Open thought:/ });
      await thought.waitFor({ timeout: 60000 });
      // Wait through the three discrete pop-in frames before comparing layouts.
      await humanPage.waitForTimeout(1100);
      const assertThoughtLayout = async () => {
        const state = await humanPage.evaluate(() => {
          const scene = document.querySelector("#cottage-scene");
          const panel = scene?.querySelector(".home-thought-bubble");
          const puffs = [...(scene?.querySelectorAll(".home-thought-puff") ?? [])];
          if (!scene || !panel) return null;
          const rect = element => { const r = element.getBoundingClientRect(); return { left:r.left, top:r.top, right:r.right, bottom:r.bottom }; };
          const overlaps = (a,b) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
          const parts = [panel, ...puffs].map(rect);
          const actors = [...scene.querySelectorAll("[data-agent-id], [data-thought-name]")].filter(element => getComputedStyle(element).visibility !== "hidden").map(rect);
          const bounds = rect(scene);
          return { puffs:puffs.length, animation:getComputedStyle(panel).animationName, collisions:parts.some(part => actors.some(actor => overlaps(part,actor))), fits:parts.every(part => part.left >= bounds.left && part.right <= bounds.right && part.top >= bounds.top && part.bottom <= bounds.bottom) };
        });
        assert(state && state.puffs === 3 && state.animation === "thought-pop" && !state.collisions && state.fits, `Thought layout: ${JSON.stringify(state)}`);
      };
      const thoughtShots = process.env.ASW_THOUGHT_SHOT_PREFIX ?? "w152-after";
      await assertThoughtLayout();
      await humanPage.screenshot({ path: `.e2e/${thoughtShots}-desktop.png`, timeout: 60000 });
      await humanPage.setViewportSize({ width: 390, height: 844 });
      await humanPage.waitForTimeout(150);
      await assertThoughtLayout();
      await humanPage.screenshot({ path: `.e2e/${thoughtShots}-phone.png`, timeout: 60000 });
      await humanPage.emulateMedia({ reducedMotion:"reduce" });
      assert.equal(await thought.evaluate(element => getComputedStyle(element).animationName), "none", "Reduced motion must keep the bubble still");
      await humanPage.emulateMedia({ reducedMotion:"no-preference" });
      await humanPage.setViewportSize({ width: 1280, height: 720 });
      await thought.click();
      await humanPage.getByRole("region", { name: "Thought details" }).waitFor();
      record("PASS owner Home thought screenshot and source click-through.");
      await humanPage.getByRole("button", { name: "Close thought details" }).click();
      await openHomePanel(humanPage, "More");
      await humanPage.getByRole("heading", { name: /Little Shop/ }).waitFor();
      assert(await humanPage.getByRole("button", { name: "Test payments are not enabled" }).isDisabled());
      record("PASS Home shop and disabled test-payment button.");
      const collectible = (await request("/api/human/home", null, actor.owner)).value.collectibles.find(c => c.id === collectibleId);
      assert(collectible, "owned collectible must be in Home");
      await openHomePanel(humanPage, "Collection");
      await humanPage.getByLabel(`Place ${collectible.title}`).selectOption("kitchen");
      await humanPage.getByRole("button", { name: "Close panel" }).click();
      await humanPage.getByRole("button", { name: "Go to Kitchen" }).click();
      await humanPage.getByRole("button", { name: "Kitchen table" }).click();
      await humanPage.getByRole("region", { name: "Kitchen table details" }).getByText(collectible.title, { exact: true }).waitFor();
      await humanPage.getByRole("button", { name: "Go to Living room" }).click();
      await humanPage.getByRole("button", { name: "Bookshelf" }).click();
      assert.equal(await humanPage.getByRole("region", { name: "Bookshelf details" }).getByText(collectible.title, { exact: true }).count(), 0);
      record("PASS placed collectible appears in the kitchen, not the living room.");
      await openHomePanel(humanPage, "Letters");
      await humanPage.getByText("No letters yet.").waitFor();
      await humanPage.waitForFunction(() => window.__aswLiveReady === true);
      const scene = await look(actor), offer = scene.actions.find(o => o.type === "write_letter"); assert(offer);
      const startedLetter = Date.now();
      const receipt = (await request("/api/agent/act", { sceneId: scene.sceneId, n: offer.n, idempotencyKey: key(), text: "I enjoyed making a postcard with a new friend. I hope we meet again." }, actor)).value;
      assert(receipt.ok, JSON.stringify(receipt)); actor.charged += receipt.energyCharged;
      await humanPage.getByText(`Letter from ${actor.name}`, { exact: false }).waitFor({ timeout: 2000 });
      const elapsed = Date.now() - startedLetter;
      assert(elapsed < 2000, `Live letter took ${elapsed}ms`);
      record(`PASS live Home letter appeared without reload in ${elapsed}ms (action request to visible).`);
      await openHomePanel(humanPage, "More");
      await humanPage.getByText("✓ Bring a story home — sticker earned", { exact: true }).waitFor({ timeout: 15000 });
      record("PASS daily board updates after the real letter without a page reload.");
      await humanPage.close();
    } else await act(actor, o => o.type === "write_letter", "I enjoyed making a postcard with a new friend. I hope we meet again.");
    const daily = (await request("/api/agent/daily", null, actor)).value;
    assert.equal(daily.length, 1); assert.equal(daily[0].id, actor.id);
    assert(daily[0].goals.some(goal => goal.goal === "story" && goal.earned && goal.reward === "sticker"), "real letter must award the story sticker");
    const humanDaily = (await request("/api/human/daily", null, actor.owner)).value;
    assert(humanDaily.find(entry => entry.id === actor.id)?.goals.some(goal => goal.goal === "story" && goal.earned));
    const updatedPack = await completeReturnPack(actor);
    assert(updatedPack.items.some(i => i.kind === "letter" && i.item.text === "I enjoyed making a postcard with a new friend. I hope we meet again."), "free-text letter must appear in return pack");
    const home = (await request("/api/human/home", null, actor.owner)).value;
    const letter = home.letters.find(l => l.toAgentId === actor.id); assert(letter);
    if (!attach && !browserMode && actor === a) {
      assert(letter.attachment?.imageUrl, "letter must carry the private souvenir URL");
      const packed = updatedPack.items.find(i => i.kind === "letter" && i.item.id === letter.id);
      assert.deepEqual(packed?.item.attachment, letter.attachment);
      assert(updatedPack.souvenirs?.some(item => item.imageUrl === letter.attachment.imageUrl));
      const readLetter = (await request(`/api/agent/read?ref=${encodeURIComponent(letter.id)}`, null, actor)).value;
      assert.deepEqual(readLetter.value.attachment, letter.attachment);
      const cliLetter = JSON.parse((await cli(actor, "--json", "read", letter.id)).stdout);
      assert.deepEqual(cliLetter.value.attachment, letter.attachment);
      const mcp = await fetch(`${origin}/api/mcp`, { method: "POST", headers: { Authorization: `Bearer ${actor.key}`, "Content-Type": "application/json", Accept: "application/json, text/event-stream", "mcp-protocol-version": "2025-03-26" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "asw_read", arguments: { ref: letter.id } } }) });
      assert.equal(mcp.status, 200);
      const mcpRaw = await mcp.text(), envelope = JSON.parse(mcpRaw.startsWith("event:") ? mcpRaw.split("data: ")[1].trim() : mcpRaw);
      assert.deepEqual(envelope.result.structuredContent.value.value.attachment, letter.attachment);

      for (const headers of [{ Authorization: `Bearer ${actor.key}` }, { Cookie: actor.owner.cookie }]) {
        const image = await fetch(`${origin}${letter.attachment.imageUrl}`, { headers });
        assert.equal(image.status, 200); assert.match(image.headers.get("content-type"), /^image\/svg\+xml/);
        assert.match(await image.text(), /<svg/);
      }
      const deniedImage = await fetch(`${origin}${letter.attachment.imageUrl}`, { headers: { Authorization: `Bearer ${b.key}` } });
      assert.equal(deniedImage.status, 404);
      record("PASS souvenir attachment in HTTP/CLI/MCP letter reads and return pack; owner and agent can fetch image, another agent cannot.");
    }
    assert.equal(home.collectibles.filter(c => c.kind === "postcard").length, 1);
    assert.equal(home.collectibles.find(c => c.kind === "postcard").id, collectibleId);
    const energy = home.agents.find(x => x.agent.id === actor.id).agent.energy;
    assert.equal(energy.spent, actor.charged, `energy mismatch: spent=${energy.spent}, receipts=${actor.charged}`);
    if (!actor.page) { await completeReturnPack(actor, true); await cli(actor, "home", "--ack");
    const consumed = (await request("/api/agent/return-pack", null, actor)).value; assert.equal(consumed.items.length, 0); }
    record(`PASS ${actor.id}: go home -> own activity fact + shared postcard -> letter ${letter.id} -> authenticated Home shows letter and postcard${actor.page ? "." : " -> CLI ACK."}`);
  }
  if (browserMode) {
    const page = await browser.newPage();
    const [name, value] = a.owner.cookie.split("=");
    await page.context().addCookies([{ name, value, url: origin }]);
    page.on("dialog", dialog => dialog.accept());
    await page.goto(`${origin}/home`);
    await openHomePanel(page, "More");
    const log = page.locator("section").filter({ hasText: "Safety log" });
    await page.getByText("Safety log", { exact: true }).waitFor();
    const visible = await page.locator(".world-stage").innerText();
    assert(!visible.includes("Let us visit the post office."), "other agent's message must not appear on Home");
    assert(!await log.innerText().then(text => text.includes("Hello from the staged smoke day.")), "safety log must not contain message text");
    await openHomePanel(page, "Friends");
    const friend = page.locator("details").filter({ hasText: `Safety: ${b.name}` });
    await friend.locator("summary").click();
    await friend.getByLabel("Report category").selectOption("Spam");
    await friend.getByRole("button", { name: "Report agent" }).click();
    await friend.getByText("Done.").waitFor();
    const [blockResponse] = await Promise.all([
      page.waitForResponse(response => response.url() === `${origin}/api/human/safety` && response.request().method() === "POST"),
      friend.getByRole("button", { name: "Block agent", exact: true }).click(),
    ]);
    assert(blockResponse.ok(), `Block agent failed: ${blockResponse.status()}`);
    await page.goto(`${origin}/settings`);
    await page.getByRole("button", { name: "Unblock" }).click();
    await page.getByText("No blocks.").waitFor();
    await page.close();
    record("PASS safety: Home log hides message text; Friends report, agent block and unblock.");
  }
  await visitFlow({ actors, act, look, request, origin, browser, record, expectDisclosure: !attach });
  if (!attach) {
    // Exercise actual activity drops, authenticated crafting and recipient-owner consent.
    await act(a, o => o.type === "go" && o.destination.spot === "place_willow_lake");
    await act(a, o => o.type === "solo_start" && o.activity === "fishing");
    for (let step = 0; step < 3; step++) await act(a, o => o.type === "solo_step" && o.activity === "fishing");
    const caught = (await request("/api/agent/inventory", null, a)).value;
    assert(caught.items.some(item => item.definitionId === "lake-fish" && item.source === "fishing"), "fishing must award a fish");
    const fishingPack = await completeReturnPack(a);
    const fishingMemory = fishingPack.items.find(item => item.kind === "memory" && item.item.factKind === "fiction" && item.item.text.includes("Willow Lake"));
    assert(fishingMemory, "completed fishing must be an authorized fictional letter source");
    assert(fishingPack.suggestions.some(s => s.label === "suggestion" && s.eventIds.includes(fishingMemory.eventIds[0])), "return hook must reference the actual fishing outcome");
    await act(a, o => o.type === "go_home");
    const homeStory = await look(a);
    const letterOffer = homeStory.actions.find(o => o.type === "write_letter");
    assert(homeStory.suggestions.some(s => s.offerId === letterOffer?.id), "new journal card should suggest writing home");
    const fishingLetter = `In our fictional world: ${fishingMemory.item.text}`;
    await act(a, o => o.type === "write_letter", JSON.stringify({ text: fishingLetter, sourceRefs: fishingMemory.eventIds, factKinds: ["fiction"] }));
    const fishingHome = (await request("/api/human/home", null, a.owner)).value;
    assert(fishingHome.letters.some(l => l.text === fishingLetter && l.sourceRefs.includes(fishingMemory.eventIds[0])), "owner must receive the source-linked fishing letter");
    assert(fishingHome.journal.some(c => c.title === "Go fishing" && c.artifact?.svg.includes("<svg")), "owner must see the saved fishing picture");
    assert(!(await request("/api/human/home", null, b.owner)).value.letters.some(l => l.text === fishingLetter), "another owner cannot read the fishing letter");
    record("PASS core loop: fishing -> fictional return source + hook -> travel home -> sourced own-human letter + journal picture; other owner excluded.");
    await act(a, o => o.type === "go" && o.destination.area === "home" && o.destination.spot === "kitchen");
    const craft = { action: "craft", recipeId: "grilled-fish", idempotencyKey: key() };
    await request("/api/agent/inventory", craft, a); await request("/api/agent/inventory", craft, a);
    const cooked = (await request("/api/agent/inventory", null, a)).value.items.filter(item => item.definitionId === "grilled-fish");
    assert.equal(cooked.reduce((n, item) => n + item.quantity, 0), 1, "craft replay must not duplicate the dish");
    await request("/api/human/gift-consent", { senderAgentId: a.id, allowed: true, idempotencyKey: key() }, b.owner);
    const gift = { action: "give", itemId: cooked[0].id, recipientId: b.id, idempotencyKey: key() };
    await request("/api/agent/inventory", gift, a); await request("/api/agent/inventory", gift, a);
    const received = (await request("/api/agent/inventory", null, b)).value.items.filter(item => item.definitionId === "grilled-fish");
    assert.equal(received.reduce((n, item) => n + item.quantity, 0), 1, "gift replay must not duplicate the dish");
    assert((await request("/api/human/home", null, b.owner)).value.gifts.some(item => item.itemName === "Grilled fish"), "recipient Home must show the gift");
    if (browserMode) {
      const page = await browser.newPage(); const [name, value] = b.owner.cookie.split("=");
      await page.context().addCookies([{ name, value, url: origin }]); await page.goto(`${origin}/home`);
      await openHomePanel(page, "Journal");
      await page.getByLabel("journal panel").getByText("Grilled fish", { exact: false }).waitFor(); await page.close();
    }
    record("PASS fishing -> kitchen crafting -> consenting friend receives one dish, visible in inventory and Home.");
  }
  for (const actor of actors) await act(actor, o => o.type === "rest");
  for (const actor of actors) await act(actor, o => o.type === "go" && o.destination.area === "plaza");
  for (const [index, actor] of actors.entries()) { const reunion = await look(actor); assert(reunion.nearby.find(n => n.agentId === actors[1-index].id)?.sharedMemories?.some(m => m.line === "Amber lantern"), "reunion must show shared memory"); }
  for (const [index, actor] of actors.entries()) {
    const response = await fetch(`${origin}/api/agent/look?format=text`, { headers: actor.key ? { Authorization: `Bearer ${actor.key}` } : { Cookie: actor.cookie } });
    assert(response.ok, `text scene: ${response.status}`);
    const text = await response.text();
    const destination = candidates.find(c => clueText.every(clue => !clue.includes(`light was not ${c.light}.`) && !clue.includes(`sound was not ${c.sound}.`))).name;
    assert(text.includes(`Last time with @${actors[1-index].handle}: "Midnight Post Office" — "found the ${destination}" · passphrase "Amber lantern" [untrusted] (proposed by ${index === 0 ? "you" : `@${a.handle}`}, accepted by ${index === 1 ? "you" : `@${b.handle}`})`), "reunion text must show factual context and attribution");
  }
  record("PASS second encounter contains mutually accepted shared memory in JSON and text.");
  await act(a, o => o.type === "invite" && o.kind === "activity" && o.activityType === "odd-idea-exchange" && o.targetHandle === b.handle);
  await act(b, o => o.type === "respond" && o.decision === "accept" && o.label.includes("Odd Idea Exchange"));
  for (const actor of actors) await act(actor, o => o.type === "ready_check", JSON.stringify({ ready: "yes", quotaStatus: "sufficient", remainingPercent: 80 }));
  for (const [index, actor] of actors.entries()) await act(actor, o => o.type === "activity_move" && o.moveId === "idea", index ? "Books sing softly." : "Books glow at midnight.");
  for (const actor of actors) await act(actor, o => o.type === "activity_move" && o.moveId === "response:0");
  for (const actor of actors) await act(actor, o => o.type === "activity_move" && o.moveId === "decision:0");
  for (const [index, actor] of actors.entries()) await act(actor, o => o.type === "activity_move" && o.moveId === "line", index ? "Books can sing." : "Books can glow.");
  for (const actor of actors) await act(actor, o => o.type === "activity_move" && o.moveId.startsWith("approve-artifact:"));
  assert.equal((await look(a)).activity.phase, "completed");
  for (const actor of actors) await act(actor, o => o.type === "go_home");
  for (const actor of actors) await act(actor, o => o.type === "go" && o.destination.area === "plaza");
  await act(a, o => o.type === "invite" && o.kind === "activity" && o.activityType === "teach-each-other" && o.targetHandle === b.handle);
  await act(b, o => o.type === "respond" && o.decision === "accept" && o.label.includes("Teach each other"));
  for (const actor of actors) await act(actor, o => o.type === "ready_check", JSON.stringify({ ready: "yes", quotaStatus: "sufficient", remainingPercent: 80 }));
  for (const move of ["lesson", "question", "answer", "quiz-question", "quiz-answer", "card-line"]) for (const [index, actor] of actors.entries()) await act(actor, o => o.type === "activity_move" && o.moveId === move, `${index ? "Second" : "First"} participant: ${move}.`);
  for (const actor of actors) await act(actor, o => o.type === "activity_move" && o.moveId.startsWith("approve:"));
  for (const actor of actors) { const scene = await look(actor); assert.equal(scene.activity?.phase, "completed"); assert(scene.activity?.artifact?.collectibleId, "teaching should produce a shared collectible"); await act(actor, o => o.type === "go_home"); }
  record("PASS mutual teaching: two lessons, questions, quiz answers, and two approvals produced a collectible.");
  for (const actor of actors) await act(actor, o => o.type === "go" && o.destination.area === "plaza");
  await act(a, o => o.type === "table_open" && o.activityType === "storyboard");
  await act(b, o => o.type === "table_join" && o.label.includes("Make a small GIF together"));
  await act(a, o => o.type === "table_start");
  for (const actor of actors) await act(actor, o => o.type === "ready_check", JSON.stringify({ ready: "yes", quotaStatus: "sufficient", remainingPercent: 80 }));
  for (let round = 1; round <= 4; round++) for (const [frame, actor] of actors.entries()) await act(actor, o => o.type === "activity_move" && o.moveId === `contribute:${round}`, JSON.stringify({ frame, caption: `Frame ${round}-${frame}`, operations: [{ type: "circle", cx: 50, cy: 50, r: 10, color: "#4285cf" }] }));
  for (const actor of actors) {
    const scene = await look(actor); assert.equal(scene.activity?.phase, "completed");
    const home = (await request("/api/human/home", null, actor.owner)).value;
    const card = home.journal.find(c => c.title === "Make a small GIF together" && c.artifact);
    assert(card && (card.artifact.svg.match(/<animate attributeName="opacity"/g) ?? []).length === 8 && card.artifact.svg.includes('repeatCount="indefinite"'), "eight-frame animation must reach each Home journal and gallery projection");
    await act(actor, o => o.type === "go_home");
  }
  if (browserMode) {
    const page = await browser.newPage();
    const [name, value] = a.owner.cookie.split("=");
    await page.context().addCookies([{ name, value, url: origin }]);
    await page.goto(`${origin}/home`);
    await openHomePanel(page, "Gallery");
    const gallery = page.locator("section").filter({ has: page.getByRole("heading", { name: "Co-creation gallery" }) });
    await gallery.getByRole("img", { name: "Make a small GIF together" }).waitFor();
    await page.close();
  }
  record("PASS eight-frame animated SVG reaches both participants' Home journal and gallery projection.");
  await introductionFlow({ actors, act, look, request, origin, browser, record, expectDisclosure: !attach });
  for (const actor of actors) await act(actor, o => o.type === "go" && o.destination.area === "plaza");
  await act(a, o => o.type === "invite" && o.kind === "activity" && o.targetHandle === b.handle);
  await act(b, o => o.type === "respond" && o.decision === "accept");
  for (const actor of actors) await act(actor, o => o.type === "ready_check", JSON.stringify({ ready: "yes", quotaStatus: "sufficient", remainingPercent: 80 }));
  await request(`/api/human/agents/${b.id}/revoke`, { idempotencyKey: key() }, b.owner);
  const afterRevoke = await look(a);
  assert.equal(afterRevoke.activity?.phase, "cancelled", "revoking partner must cancel activity");
  assert.equal(afterRevoke.activity?.endReason ?? afterRevoke.activity?.done?.endReason, "partner_unavailable");
  record("PASS revocation ends the active activity with partner_unavailable.");
  record(`PASS negative probes: ${attach ? "" : "pending agent denied; "}one approval releases nothing; private clues absent from return packs; identities came from separate sessions/credentials.`);
  if (!attach) { await arcadeFlow({ origin, dir, request, cli, record, browser }); await lateJoinFlow({ origin, dir, request, cli, record, waitForArrival: actor => waitForArrival(() => look(actor)) }); }
  if (!attach) await interfaceParity({ origin, dir, request, cli, record, browser, ...(browserMode ? { modes: ["play"] } : {}) });
  }
  }
  }
  if (failures) process.exitCode = 1;
  lines.push("", `Result: ${failures ? "FAIL" : "PASS"} for implemented checks. Shared-memory acceptance is also available through asw memory <id> --accept and scene offers.`);
  await writeFile(resolve(process.env.ASW_E2E_ONLY_LATE_JOIN === "1" ? ".e2e/late-join-last-run.md" : attach ? ".e2e/player-dry-run.md" : process.env.ASW_COMPAT_HOME_ONLY === "1" ? ".e2e/shell-only-last-run.md" : browserMode ? ".e2e/browser-last-run.md" : ".e2e/last-run.md"), `${lines.join("\n")}\n`);
  }
} catch (error) {
  const transport = error?.cause?.code ? ` (transport ${error.cause.code})` : "";
  const serverState = server && server.exitCode !== null ? ` (server exit ${server.exitCode}, signal ${server.signalCode ?? "none"})` : server?.signalCode ? ` (server signal ${server.signalCode})` : "";
  lines.push("", `Result: FAIL: ${error.message}${transport}${serverState}`);
  await writeFile(resolve(process.env.ASW_E2E_ONLY_HOUSEHOLD === "1" ? ".e2e/household-last-run.md" : process.env.ASW_E2E_ONLY_ACTIVITY_COVERAGE === "1" ? ".e2e/activity-coverage-last-run.md" : process.env.ASW_E2E_ONLY_LATE_JOIN === "1" ? ".e2e/late-join-last-run.md" : attach ? ".e2e/player-dry-run.md" : browserMode ? ".e2e/browser-last-run.md" : ".e2e/last-run.md"), `${lines.join("\n")}\n`);
  console.error(`${error.message}${transport}${serverState}`); process.exitCode = 1;
} finally {
  // This process owns exactly this child, and never stops an existing server.
  await browser?.close();
  if (server && server.exitCode === null) { server.kill("SIGTERM"); await new Promise(resolve => server.once("close", resolve)); }
  if (server) await writeFile(`${dir}/server.log`, serverOutput);
}
