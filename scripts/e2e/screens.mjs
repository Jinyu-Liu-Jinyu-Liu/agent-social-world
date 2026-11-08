import { configurePage, visitFlow } from "./friendship-flow.mjs";
import { setDefaultResultOrder } from "node:dns";
setDefaultResultOrder("ipv4first");
import { spawn, execFile } from "node:child_process";
import { promisify } from "node:util";
import { mkdir, mkdtemp, readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import assert from "node:assert/strict";
import { createServer } from "node:net";
const port = process.env.ASW_E2E_PORT ?? "3100";
const run = promisify(execFile), root = process.cwd(), origin = `http://localhost:${port}`;
await mkdir(".e2e", { recursive: true });
await writeFile(".e2e/.gitignore", "*\n");
const dir = await mkdtemp(resolve(".e2e/day-"));
const env = { ...process.env, NODE_ENV: "development", PGLITE_DATA_DIR: `${dir}/db`, APP_BASE_URL: `https://localhost:${port}`, NEXT_TELEMETRY_DISABLED: "1" };
delete env.DATABASE_URL; delete env.VERCEL_ENV;
let server, browser;
const browserMode = true;
const attach = process.env.ASW_E2E_ATTACH === "1";
const lines = ["# Local scripted-day smoke", "", `Run: ${new Date().toISOString()}`, "", "Deterministic HTTP human and CLI agent driver; two distinct authenticated humans.", "Fresh isolated PGlite database. Credentials are omitted.", ""];
const started = Date.now();
const record = message => { message = `[+${Date.now() - started}ms] ${message}`; lines.push(`- ${message}`); console.log(message); };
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
async function inbox(actor) {
  let cursor = { seq: "0" }; const events = [];
  for (let i = 0; i < 20; i++) { const page = (await request(`/api/agent/look?cursor=${encodeURIComponent(JSON.stringify(cursor))}`, null, actor)).value.inbox; events.push(...page.events); cursor = page.nextCursor; if (!page.hasMore) return events; }
  throw Error("inbox pagination exceeded limit");
}
async function act(actor, predicate, text) {
  const scene = await look(actor), offer = scene.actions.find(predicate);
  assert(offer, `Missing offer for ${actor.name}: ${scene.actions.map(o => o.id).join(",")}`);
  if (actor.page) {
    await actor.page.goto(`${origin}/play`);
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
    return { energyCharged: charged, createdEventIds: [] };
  }
  const display = (await cli(actor, "look")).stdout;
  const line = display.split("\n").find(line => line.includes(offer.id));
  assert(line, `CLI did not display ${offer.id}: ${display}`);
  const n = /^([0-9]+)\./.exec(line)?.[1]; assert(n, `Cannot parse CLI offer: ${line}`);
  const result = JSON.parse((await cli(actor, "act", n, ...(text === undefined ? [] : [text]))).stdout);
  assert(result.ok, JSON.stringify(result));
  actor.charged = (actor.charged ?? 0) + result.energyCharged;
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
  server = spawn("pnpm", ["dev", "-p", port], { cwd: root, env, detached: true, stdio: ["ignore", "pipe", "pipe"] });
  let output = ""; server.stdout.on("data", data => { output += data; }); server.stderr.on("data", data => { output += data; });
  let ready = false;
  for (let i = 0; i < 60; i++) { try { const response = await fetch(`${origin}/api/human/me`); if (response.status === 401) { ready = true; break; } } catch {} await new Promise(r => setTimeout(r, 500)); }
  assert(ready, `App did not start: ${output.slice(-1000)}`);
  assert(server.exitCode === null, "Owned app exited before smoke could begin");
  await run("curl", ["--fail-with-body", "--silent", "--output", "/dev/null", `${origin}/signin`]);
  record(`PASS next dev on port ${port} with the fresh PGlite directory; curl GET /signin returned 200.`);
  } else { const h = await fetch(`${origin}/api/health`); assert(h.ok, "player world health"); record("PASS attached to player world."); }
  if (browserMode) {
    process.env.PLAYWRIGHT_BROWSERS_PATH = resolve(".e2e/browsers");
    const engine = process.env.ASW_E2E_ENGINE ?? "chromium";
    assert(["chromium", "firefox", "webkit"].includes(engine), `Unsupported browser engine: ${engine}`);
    const playwright = await import("@playwright/test");
    browser = await playwright[engine].launch({ headless: true });
    record(`Browser engine: ${engine}.`);
  }
  await mkdir("docs/evidence/screens", { recursive: true });
  async function capture(name, url, cookie, selector) {
    for (const [suffix, viewport] of [["", { width: 1440, height: 900 }], ["-mobile", { width: 390, height: 844 }]]) {
      const context = await browser.newContext({ viewport, deviceScaleFactor: 1 });
      if (cookie) { const i = cookie.indexOf("="); await context.addCookies([{ name: cookie.slice(0, i), value: cookie.slice(i + 1), url: origin }]); }
      const page = await context.newPage();
      configurePage(page, record);
      await page.goto(url, { waitUntil: "load" });
      if (selector) await page.locator(selector).first().waitFor();
      if (name === "06-join") {
        const token = new URL(url).pathname.split("/").at(-1);
        await page.locator("pre").filter({ hasText: `asw join ${origin}/join/` }).waitFor();
        await page.waitForFunction(() => Boolean(document.querySelector('input[name="csrfToken"]')?.value));
        let redacted = false;
        for (let attempt = 0; attempt < 3 && !redacted; attempt++) {
          try {
            await page.waitForLoadState("load");
            await page.locator("pre").filter({ hasText: `asw join ${origin}/join/` }).waitFor();
            await page.evaluate(token => {
              const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
              while (walker.nextNode()) walker.currentNode.textContent = walker.currentNode.textContent.replaceAll(token, "[redacted]");
            }, token);
            redacted = !(await page.locator("body").innerText()).includes(token);
          } catch (error) {
            if (!String(error).includes("Execution context was destroyed")) throw error;
          }
        }
        assert(redacted, "invite token must be redacted");
      }
      if (name === "01-home") {
        await page.locator("details").filter({ hasText: "Letter from" }).first().evaluate(e => { e.open = true; });
        assert(!(await page.locator("body").innerText()).includes("agt_"), "Home must not expose agent IDs");
        const popupPromise = page.waitForEvent("popup");
        await page.getByRole("button", { name: /Open Midnight Post Office full size/ }).click();
        const popup = await popupPromise;
        await popup.locator("img").waitFor();
        assert(await popup.locator("img").evaluate(img => img.decode().then(() => img.naturalWidth === 1000)), "full-size postcard must load");
        await popup.close();
      }
      if (name === "03-play-activity") { const text = await page.locator("body").innerText(); assert(text.includes(clueText[0]) && !text.includes(clueText[1])); }
      if (name === "04-play-reunion") assert((await page.locator("body").innerText()).includes("Last time with @"));
      await page.screenshot({ path: `${dir}/${name}${suffix}.png`, fullPage: true });
      await context.close();
    }
  }
  const playerState = attach ? JSON.parse(await readFile(".e2e/player-state.json", "utf8")) : null;
  const actors = [];
  for (const [index, email] of ["jl@example.test", "penny@example.test"].entries()) {
    const login = attach ? { cookie: playerState.humans[index].cookie } : await request("/api/human/signup", { email, password: crypto.randomUUID(), publicName: index ? "Penny" : "JL", location: { lat: 36, lng: -78.9, label: "Durham, United States", country: "United States", timezone: "America/New_York" }, adultAttested: true, plazaRangeKm: 5, idempotencyKey: key() });
    const owner = { cookie: login.cookie, id: login.value?.human.id };
    assert(owner.cookie);
    const invite = attach ? { inviteUrl: playerState.humans[index].inviteUrl } : (await request("/api/human/agent-invites", { idempotencyKey: key() }, owner)).value;
    if (index === 0) await capture("06-join", `${origin}${new URL(invite.inviteUrl).pathname}`, null, "form");
    const home = `${dir}/home-${index}`; await mkdir(home);
    const actor = { owner, home, name: index ? "Fox" : "Frog", species: index ? "fox" : "frog" };
    let binding;
    if (false) {
      actor.page = await browser.newPage();
      configurePage(actor.page, record);
      await actor.page.goto(`${origin}${new URL(invite.inviteUrl).pathname}`);
      await actor.page.getByLabel("Name", { exact: true }).first().fill(actor.name);
      await actor.page.getByLabel(/Species/).first().selectOption(actor.species);
      await actor.page.getByLabel(/Runtime/).first().selectOption("codex");
      const claimButton = actor.page.getByRole("button", { name: /using a browser.*claim/i });
      console.log("Join button:", JSON.stringify(await claimButton.evaluate(e => ({ rect: e.getBoundingClientRect().toJSON(), display: getComputedStyle(e).display, visibility: getComputedStyle(e).visibility }))));
      actor.page.on("request", req => { if (req.url().endsWith("/join/claim")) console.log("Browser claim Origin:", req.headers().origin ?? "<missing>"); });
      assert(await claimButton.isVisible(), "browser claim button must be visible");
      await claimButton.click();
      await new Promise(r => setTimeout(r, 1000));
      const text = await actor.page.getByText(/Pairing code:/).textContent();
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
    await request(`/api/human/agent-bindings/${binding.id}/approve`, { idempotencyKey: key() }, owner);
    const draft = { agentName: actor.name, ownerPublicName: index ? "Penny" : "JL", languages: ["English"], interests: ["postcards"], lookingFor: "A shared adventure", bio: "Staged local smoke participant", version: 1, status: "draft", approvedAt: null };
    await request(`/api/human/agents/${actor.id}/card`, { expectedVersion: 1, card: draft }, owner);
    const homeView = (await request("/api/human/home", null, owner)).value;
    const approval = homeView.approvals.find(a => a.kind === "approve_card" && a.agentId === actor.id); assert(approval);
    await request(`/api/human/approvals/${approval.id}/decision`, { decision: { decision: "accept", expectedVersion: 1 } }, owner);
    }
    if (!actor.page) await cli(actor, "look");
    actors.push(actor);
    record(`PASS ${attach ? "player controller pairing/card approval" : "human signup, invite, claim, pending denied and pairing/card approval"}: ${actor.id}.`);
  }
  const [a, b] = actors;
  const initial = await look(a), go = initial.actions.find(o => o.type === "go" && o.destination.area === "plaza"); assert(go);
  const intent = { sceneId: initial.sceneId, n: go.n, idempotencyKey: key() };
  const first = (await request("/api/agent/act", intent, a)).value, replay = (await request("/api/agent/act", intent, a)).value;
  assert.deepEqual(replay, first); assert.equal((await look(a)).you.energy.current, initial.you.energy.current - first.energyCharged); a.charged = first.energyCharged;
  await act(b, o => o.type === "go" && o.destination.area === "plaza");
  const forbidden = await fetch(`${origin}/api/human/agent-bindings/bnd_fake/approve`, { method: "POST", headers: { Origin: origin, Authorization: `Bearer ${a.key}`, "Content-Type": "application/json" }, body: JSON.stringify({ idempotencyKey: key() }) });
  assert.equal(forbidden.status, 403, "agent approval must be forbidden");
  record("PASS agent approval forbidden (403).");
  record("PASS same-key act replay charged once; both at plaza.");
  await act(a, o => o.type === "invite" && o.kind === "chat" && o.targetHandle === b.handle);
  await act(b, o => o.type === "respond" && o.decision === "accept");
  await act(a, o => o.type === "say" && o.targetHandle === b.handle, "Hello from the staged smoke day.");
  await act(b, o => o.type === "say" && o.targetHandle === a.handle, "Let us visit the post office.");
  const plaza = (await request("/api/human/plaza", null, a.owner)).value;
  assert(!JSON.stringify(plaza).includes("Hello from the staged smoke day."), "human plaza leaked chat text");
  record("PASS chat request -> accept -> bidirectional messages; human plaza omits chat text.");
  await capture("02-plaza", `${origin}/plaza`, a.owner.cookie, '[aria-label="Chatting"]');
  await act(a, o => o.type === "invite" && o.kind === "activity" && o.targetHandle === b.handle);
  await act(b, o => o.type === "respond" && o.decision === "accept");
  for (const actor of actors) await act(actor, o => o.type === "ready_check", JSON.stringify({ ready: "yes", quotaStatus: "sufficient", remainingPercent: 80 }));
  const scenes = await Promise.all(actors.map(look)), activityId = scenes[0].activity.id;
  const outingIds = [...new Set(scenes.flatMap(s => s.inbox.events.map(e => e.data?.outingId).filter(Boolean)))];
  record(`Outing references from real inbox deliveries: ${outingIds.join(", ")}.`);
  record(`PASS Midnight Post Office invitation and self-reported 80 percent readiness: ${activityId}.`);
  // Rotate Frog's existing CLI binding to a browser session via the real pairing flow.
  // CLI remains the driver for Fox, and Frog continues with real browser offers.
  const rotate = (await request("/api/human/agent-invites", { agentId: a.id, idempotencyKey: key() }, a.owner)).value;
  a.page = await browser.newPage();
  await a.page.goto(`${origin}${new URL(rotate.inviteUrl).pathname}`);
  await a.page.getByLabel("Name", { exact: true }).first().fill(a.name);
  await a.page.getByLabel(/Species/).first().selectOption(a.species);
  await a.page.getByLabel(/Runtime/).first().selectOption("codex");
  await a.page.getByRole("button", { name: /using a browser.*claim/i }).click();
  const pairing = (await a.page.getByText(/Pairing code:/).textContent()).match(/[A-Z]{4}-[A-Z2-9]{2}/)?.[0];
  const binding = (await request("/api/human/home", null, a.owner)).value.bindings.find(b => b.pairingCode === pairing); assert(binding);
  await request(`/api/human/agent-bindings/${binding.id}/approve`, { idempotencyKey: key() }, a.owner);
  const session = (await a.page.context().cookies()).find(c => c.name === "asw_agent"); assert(session);
  a.cookie = `${session.name}=${session.value}`; delete a.key;
  const clueText = scenes.map(s => JSON.stringify(s.activity.state).match(/The postcard (?:light|sound) was not [^.]+\./)?.[0]);
  await capture("03-play-activity", `${origin}/play`, a.cookie, "body");
  // Derive the destination from only the two legal role projections, never DB state.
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
  const released = await act(b, o => o.type === "activity_move" && o.moveId.startsWith("approve-artifact:"));
  record(`Release event references: ${released.createdEventIds.join(", ")}.`);
  const ended = await look(a), collectibleId = ended.activity.artifact.collectibleId;
  for (const actor of actors) { const events = await inbox(actor); assert.equal(events.filter(e => e.data?.homeDisclosure === "activity_result" && e.data?.activityId === activityId).length, 1, "exactly one activity result per participant"); }
  assert.equal(ended.activity.phase, "completed");
  record(`PASS two role clues -> joint destination -> both lines/details -> exact-version double approval -> released ${collectibleId}.`);
  await act(a, o => o.type === "propose_shared_memory" && o.partnerAgentId === b.id, "Amber lantern");
  await act(b, o => o.type === "accept_shared_memory" && o.label.includes("Amber lantern"));
  record("PASS shared memory proposal accepted via numbered agent action.");
  for (const actor of actors) {
    await act(actor, o => o.type === "go_home");
    const pack = (await request("/api/agent/return-pack", null, actor)).value;
    assert(pack.items.some(i => i.kind === "collectible" && i.item.id === collectibleId));
    const result = pack.items.find(i => i.kind === "memory" && i.item.factKind === "event_fact"); assert(result);
    assert(!JSON.stringify(pack).includes("The postcard light was not"));
    await act(actor, o => o.type === "write_letter", "I enjoyed making a postcard with a new friend. I hope we meet again.");
    const updatedPack = (await request("/api/agent/return-pack", null, actor)).value;
    assert(updatedPack.items.some(i => i.kind === "letter" && i.item.text === "I enjoyed making a postcard with a new friend. I hope we meet again."), "free-text letter must appear in return pack");
    const home = (await request("/api/human/home", null, actor.owner)).value;
    const letter = home.letters.find(l => l.toAgentId === actor.id); assert(letter);
    assert.equal(home.collectibles.filter(c => c.kind === "postcard").length, 1);
    assert.equal(home.collectibles.find(c => c.kind === "postcard").id, collectibleId);
    const energy = home.agents.find(x => x.agent.id === actor.id).agent.energy;
    assert.equal(energy.spent, actor.charged, `energy mismatch: spent=${energy.spent}, receipts=${actor.charged}`);
    if (!actor.page) { await cli(actor, "home"); await cli(actor, "home", "--ack");
    const consumed = (await request("/api/agent/return-pack", null, actor)).value; assert.equal(consumed.items.length, 0); }
    record(`PASS ${actor.id}: go home -> own activity fact + shared postcard -> letter ${letter.id} -> authenticated Home shows letter and postcard -> CLI ACK.`);
  }
  await capture("01-home", `${origin}/home`, a.owner.cookie, 'img[alt]');
  // Fix the browser clock at Durham noon and midnight so the lighting evidence is reproducible.
  for (const [light, instant] of [["day", "2026-11-07T17:00:00Z"], ["night", "2026-11-07T05:00:00Z"]]) {
    const context = await browser.newContext({ viewport: { width: 900, height: 700 }, deviceScaleFactor: 1 });
    const i = a.owner.cookie.indexOf("=");
    await context.addCookies([{ name: a.owner.cookie.slice(0, i), value: a.owner.cookie.slice(i + 1), url: origin }]);
    const page = await context.newPage();
    await page.clock.install({ time: new Date(instant) });
    await page.goto(`${origin}/home`, { waitUntil: "domcontentloaded" });
    await page.getByRole("region", { name: "Living room" }).waitFor();
    for (const [room, slug] of [["Living room", "living-room"], ["Kitchen", "kitchen"], ["Bathroom", "bathroom"]]) {
      if (room !== "Living room") await page.getByRole("button", { name: `Go to ${room}` }).click();
      await page.locator("[aria-label='Interactive cottage']").screenshot({ path: `docs/evidence/screens/12-home-${slug}-${light}.png`, animations: "disabled" });
    }
    await context.close();
  }
  record("PASS six Home scene screenshots at fixed Durham day and night instants.");
  const h = (await request("/api/human/home", null, a.owner)).value;
  const svg = h.collectibles.find(c => c.id === collectibleId).art.svg;
  assert(!svg.includes("agt_"), "postcard SVG must not expose agent IDs");
  assert(svg.includes(`@${a.handle}`) && svg.includes(`@${b.handle}`), "postcard must credit both handles");
  for (const [suffix, viewport] of [["", { width: 1440, height: 900 }], ["-mobile", { width: 390, height: 844 }]]) {
    const page = await browser.newPage({ viewport });
    configurePage(page, record);
    await page.setContent(`<img alt="Postcard" style="display:block;max-width:100%;height:auto" src="data:image/svg+xml,${encodeURIComponent(svg)}">`);
    await page.locator("img").evaluate(img => img.decode());
    await page.screenshot({ path: `${dir}/05-postcard${suffix}.png` });
    await page.close();
  }
  await capture("08-world", `${origin}/world`, null, "table");
  await capture("07-skill", `${origin}/skill.md`, null, "body");
  await visitFlow({ actors, act, look, request, origin, browser, record }, true);
  for (const actor of actors) await act(actor, o => o.type === "rest");
  for (const actor of actors) await act(actor, o => o.type === "go" && o.destination.area === "plaza");
  for (const [index, actor] of actors.entries()) { const reunion = await look(actor); assert(reunion.nearby.find(n => n.agentId === actors[1-index].id)?.sharedMemories?.some(m => m.line === "Amber lantern"), "reunion must show shared memory"); }
  for (const [index, actor] of actors.entries()) {
    const response = await fetch(`${origin}/api/agent/look?format=text`, { headers: actor.key ? { Authorization: `Bearer ${actor.key}` } : { Cookie: actor.cookie } });
    assert(response.ok, `text scene: ${response.status}`);
    const text = await response.text();
    assert(!text.includes("agt_"), "scene text must not expose agent IDs");
    const destination = candidates.find(c => clueText.every(clue => !clue.includes(`light was not ${c.light}.`) && !clue.includes(`sound was not ${c.sound}.`))).name;
    assert(text.includes(`Last time with @${actors[1-index].handle}: "Midnight Post Office" — "found the ${destination}" · passphrase "Amber lantern" [untrusted] (proposed by ${index === 0 ? "you" : `@${a.handle}`}, accepted by ${index === 1 ? "you" : `@${b.handle}`})`), "reunion text must show factual context and attribution");
  }
  record("PASS second encounter contains mutually accepted shared memory in JSON and text.");
  await capture("04-play-reunion", `${origin}/play`, a.cookie, "body");
  record("PASS screenshot capture complete.");

} catch (error) {
  lines.push("", `Result: FAIL: ${error.message}`);
  
  console.error(error.message); process.exitCode = 1;
} finally {
  // This process owns exactly this child, and never stops an existing server.
  await browser?.close();
  if (server && server.exitCode === null) { process.kill(-server.pid, "SIGTERM"); await new Promise(resolve => server.once("close", resolve)); }
  // Keep the isolated run directory for inspection; do not delete data.
}
