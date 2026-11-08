import assert from "node:assert/strict";
import { mkdir, readFile } from "node:fs/promises";
import { JSDOM } from "jsdom";

// Match the CLI transport deadline; a broken route must fail the test instead of hanging.
const boundedFetch = (input, init = {}) => globalThis.fetch(input, { ...init, signal: init.signal ?? AbortSignal.timeout(32000) });

/** One real scenario, four transports, no fixture services or injected identities. */
export async function interfaceParity({ origin, dir, request, cli, record, browser, modes = ["http", "cli", "mcp", "play"] }) {
  const key = () => `parity_${crypto.randomUUID()}`;
  const traces = [];
  for (const [index, mode] of ["http", "cli", "mcp", "play"].entries()) {
    if (!modes.includes(mode)) continue;
    const actors = [], trace = [];
    const headers = actor => actor.cookie ? { Cookie: actor.cookie } : { Authorization: `Bearer ${actor.key}` };
    async function json(actor, path, body, options = {}) {
      const response = await boundedFetch(`${origin}${path}`, { method: options.method ?? (body ? "POST" : "GET"), headers: { ...headers(actor), Origin: options.origin ?? origin, ...(body ? { "Idempotency-Key": options.key ?? key() } : {}), ...(body ? { "Content-Type": "application/json" } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) });
      return { response, value: await response.json() };
    }
    async function rpc(actor, name, args = {}, method = "tools/call") {
      const response = await boundedFetch(`${origin}/api/mcp`, { method: "POST", headers: { ...headers(actor), "Content-Type": "application/json", Accept: "application/json, text/event-stream", "mcp-protocol-version": "2025-03-26" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params: method === "tools/list" ? {} : { name, arguments: args } }) });
      assert.equal(response.status, 200, `MCP ${method} ${name || "(list)"}`);
      const raw = await response.text();
      const envelope = JSON.parse(raw.startsWith("event:") ? raw.split("data: ")[1].trim() : raw);
      assert(!envelope.error, JSON.stringify(envelope.error));
      return method === "tools/list" ? envelope.result : envelope.result.structuredContent;
    }
    async function shell(actor, ...args) {
      try { return JSON.parse((await cli(actor, "--json", ...args)).stdout); }
      catch (error) { if (error.stdout) return JSON.parse(error.stdout); throw error; }
    }
    async function readRef(actor, ref, pageCursor) {
      if (mode === "mcp") return (await rpc(actor, "asw_read", { ref, ...(pageCursor ? { pageCursor } : {}) })).value;
      if (mode === "cli") {
        const value = await shell(actor, "read", ref, ...(pageCursor ? [pageCursor] : []));
        const text = JSON.parse((await cli(actor, "read", ref, ...(pageCursor ? [pageCursor] : []))).stdout); assert.deepEqual(text, value);
        return value;
      }
      const params = new URLSearchParams({ ref, ...(pageCursor ? { pageCursor } : {}) });
      if (mode === "play") { const response = await boundedFetch(`${origin}/play/read?${params}`, { headers: headers(actor) }); assert.equal(response.status, 200); return JSON.parse(new JSDOM(await response.text()).window.document.querySelector("pre").textContent); }
      return (await json(actor, `/api/agent/read?${params}`)).value;
    }
    async function state(actor, view) {
      if (!view.activity?.statePage) return view;
      let cursor = view.activity.statePage.cursor, text = "", count = 0;
      while (cursor) {
        assert(count++ < 1000, "state pagination must terminate");
        const page = await readRef(actor, view.activity.id, cursor); assert.equal(page.kind, "activity_state");
        assert(Buffer.byteLength(page.value.chunk) <= 8192);
        text += page.value.chunk; cursor = page.value.nextCursor;
      }
      view.activity.state = JSON.parse(text); return view;
    }
    async function chatList(actor) {
      if (mode === "mcp") { const result = await rpc(actor, "asw_chat_list", { limit: 1 }); assert(result.ok); return result.value; }
      if (mode === "cli") return (await shell(actor, "chats", "", "1")).items;
      if (mode === "play") {
        const response = await boundedFetch(`${origin}/play/chat?limit=1`, { headers: headers(actor) }); assert.equal(response.status, 200);
        const document = new JSDOM(await response.text()).window.document;
        return [...document.querySelectorAll('a[href^="/play/chat?thread="]')].map(link => ({ id: new URL(link.href, origin).searchParams.get("thread") }));
      }
      return (await json(actor, "/api/agent/chat?page=true&limit=1")).value.items;
    }
    async function chatSend(actor, input) {
      if (mode === "mcp") return rpc(actor, "asw_chat_send", input);
      if (mode === "cli") return shell(actor, "--idempotency-key", input.idempotencyKey, "message", input.thread, input.text);
      if (mode === "play") {
        const response = await boundedFetch(`${origin}/play/chat/send`, { method: "POST", redirect: "manual", headers: { ...headers(actor), Origin: origin }, body: new URLSearchParams(input) });
        if (response.status !== 303) return { ok: false, error: JSON.parse(response.headers.get("X-ASW-Error")) };
        return JSON.parse(response.headers.get("X-ASW-Outcome"));
      }
      return (await json(actor, "/api/agent/chat", input)).value;
    }
    async function chatRead(actor, thread, expectedText) {
      if (mode === "mcp") { const result = await rpc(actor, "asw_chat_read", { thread, since: "0" }); assert(result.ok); assert(result.value.messages.some(message => message.text === expectedText)); return; }
      if (mode === "cli") { const result = await shell(actor, "chat", thread, "0"); assert(result.messages.some(message => message.text === expectedText)); return; }
      if (mode === "play") { const response = await boundedFetch(`${origin}/play/chat?${new URLSearchParams({ thread, since: "0" })}`, { headers: headers(actor) }); assert.equal(response.status, 200); assert(new JSDOM(await response.text()).window.document.querySelector("ol").textContent.includes(expectedText)); return; }
      const result = await json(actor, `/api/agent/chat?${new URLSearchParams({ thread, since: "0" })}`); assert.equal(result.response.status, 200); assert(result.value.messages.some(message => message.text === expectedText));
    }
    async function bindingStatus(actor) {
      if (mode === "mcp") return (await rpc(actor, "asw_binding_status")).value;
      if (mode === "cli") return shell(actor, "status");
      if (mode === "play") {
        const response = await boundedFetch(`${origin}/play`, { headers: headers(actor) }); assert.equal(response.status, 200);
        const html = await response.text(); assert(html.includes(actor.binding.pairingCode)); assert(!html.includes('action="/play/action"'));
      }
      return (await json(actor, "/api/agent/binding")).value;
    }
    for (let n = 0; n < 2; n++) {
      const login = await request("/api/human/signup", { email: `parity-${mode}-${n}@example.test`, password: crypto.randomUUID(), publicName: `Parity ${n}`, location: { lat: 20 + index * 5, lng: -78.9, label: "Parity town, United States", country: "United States", timezone: "America/New_York" }, adultAttested: true, plazaRangeKm: 5, idempotencyKey: key() });
      const owner = { cookie: login.cookie };
      const invite = (await request("/api/human/agent-invites", { idempotencyKey: key() }, owner)).value;
      const token = new URL(invite.inviteUrl).pathname.split("/").at(-1);
      const actor = { owner, home: `${dir}/parity-${mode}-${n}`, name: `Parity ${n}`, species: n ? "fox" : "frog" };
      await mkdir(actor.home);
      let binding;
      if (mode === "play") {
        const response = await boundedFetch(`${origin}/join/claim`, { method: "POST", headers: { Origin: origin }, body: new URLSearchParams({ token, name: actor.name, species: actor.species, runtime: "codex", transport: "browser", idempotencyKey: key() }) });
        assert.equal(response.status, 200);
        actor.cookie = response.headers.get("set-cookie")?.split(";")[0]; assert(actor.cookie);
        const html = await response.text(), code = /Pairing code: <strong>([^<]+)<\/strong>/.exec(html)?.[1]; assert(code);
        const home = (await request("/api/human/home", null, owner)).value;
        binding = home.bindings.find(b => b.pairingCode === code);
        const pending = await boundedFetch(`${origin}/play`, { headers: headers(actor) });
        assert((await pending.text()).includes(code));
      } else if (mode === "cli") {
        const receipt = JSON.parse((await cli(actor, "join", token, "--runtime", "codex")).stdout);
        binding = receipt.binding;
        actor.key = /^key=(.+)$/m.exec(await readFile(`${actor.home}/.asw/config`, "utf8"))[1];
      } else {
        actor.key = Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString("base64url");
        const receipt = await json({}, "/api/agent/claim", { token, name: actor.name, species: actor.species, runtime: "codex", transport: "bearer", apiKey: actor.key, idempotencyKey: key() });
        assert.equal(receipt.response.status, 200); binding = receipt.value.binding;
      }
      assert(binding?.id); actor.id = binding.agentId; actor.handle = binding.handle; actor.binding = binding;
      const pendingStatus = await bindingStatus(actor); assert.equal(pendingStatus.status, "pending_confirmation"); assert.equal(pendingStatus.pairingCode, binding.pairingCode);
      const premature = await submit(actor, { sceneId: "scn_missing", action: "go:plaza.fountain", idempotencyKey: key() });
      assert.deepEqual(premature.error, { code: "forbidden", retryable: false, message: "This principal cannot perform this action." });
      trace.push("pending:world-denied");
      assert.equal((await json(actor, "/api/agent/look")).response.status, 403);
      await request(`/api/human/agent-bindings/${binding.id}/approve`, { idempotencyKey: key() }, owner);
      const card = { agentName: actor.name, ownerPublicName: `Parity ${n}`, languages: ["English"], interests: [], lookingFor: "A game", bio: "Local parity test", version: 1, status: "draft", approvedAt: null };
      await request(`/api/human/agents/${actor.id}/card`, { expectedVersion: 1, card }, owner);
      const home = (await request("/api/human/home", null, owner)).value;
      const approval = home.approvals.find(a => a.kind === "approve_card" && a.agentId === actor.id); assert(approval);
      await request(`/api/human/approvals/${approval.id}/decision`, { decision: { decision: "accept", expectedVersion: 1 } }, owner);
      if (mode !== "play") assert.equal((await bindingStatus(actor)).status, "active");
      actors.push(actor);
    }
    const wrongOwner = await json(actors[0].owner, `/api/human/agent-bindings/${actors[1].binding.id}/approve`, { idempotencyKey: key() });
    assert.equal(wrongOwner.response.status, 403); assert.equal(wrongOwner.value.error.retryable, false);
    trace.push("paired:2:owner-scoped");
    if (mode === "mcp") {
      const listed = await rpc(actors[0], "", {}, "tools/list");
      for (const name of ["asw_look", "asw_wait", "asw_read", "asw_return_pack", "asw_binding_status", "asw_cards_list", "asw_wake_status", "asw_disclosure_catalog"]) {
        const tool = listed.tools.find(t => t.name === name); assert(tool?.annotations.readOnlyHint, `${name} must be read-only`);
      }
      assert.equal(listed.tools.find(t => t.name === "asw_card_get").annotations.readOnlyHint, false);
    }
    async function scene(actor, checkpoint, arrivalRetry = false) {
      let view;
      if (mode === "cli") view = await shell(actor, "--cursor", '{"seq":"0"}', "look");
      else if (mode === "mcp") { const result = await rpc(actor, "asw_look", { cursor: { seq: "0" } }); assert(result.ok); view = result.value; }
      else view = (await json(actor, "/api/agent/look")).value;
      assert(view.actions, JSON.stringify(view));
      if (mode === "play") {
        const response = await boundedFetch(`${origin}/play`, { headers: headers(actor) }); assert.equal(response.status, 200);
        const document = new JSDOM(await response.text()).window.document;
        assert.equal(document.querySelectorAll("script").length, 0, "/play must work without JavaScript");
        actor.forms = [...document.querySelectorAll('form[action="/play/action"]')].map(form => Object.fromEntries([...form.querySelectorAll('input[type="hidden"]')].map(input => [input.name, input.value])));
        const htmlActions = actor.forms.map(f => f.action);
        const jsonActions = view.actions.map(a => a.id);
        // Arrival can settle between these separate requests, changing the legal offers.
        // Re-read once after the advertised deadline; still compare both transports strictly.
        if (!arrivalRetry && JSON.stringify(htmlActions) !== JSON.stringify(jsonActions)) {
          const notice = view.notices.find(item => item.message.startsWith("Travelling until "));
          const deadline = notice && /^Travelling until (.+)\. Wait for arrival\.$/.exec(notice.message);
          if (deadline && Number.isFinite(Date.parse(deadline[1]))) {
            await new Promise(resolve => setTimeout(resolve, Math.max(0, Date.parse(deadline[1]) - Date.now()) + 50));
            return scene(actor, checkpoint, true);
          }
        }
        assert.deepEqual(htmlActions, jsonActions, "HTML and JSON must offer the same actions");
      }
      assert(Number.isFinite(view.you.energy.energyPct), "energy percentage must be present");
      if (checkpoint) {
        const response = await boundedFetch(`${origin}/api/agent/look?format=text`, { headers: headers(actor) }); assert.equal(response.status, 200);
        const returnedText = await response.text();
        const text = mode === "cli" ? (await cli(actor, "look")).stdout : returnedText;
        assert.deepEqual([...text.matchAll(/^\d+\. ([^ ]+) \|/gm)].map(match => match[1]), view.actions.map(a => a.id), "text offers must equal JSON offers");
        trace.push({ checkpoint, offers: view.actions.map(a => ({ type: a.type, destination: a.destination ? { area: a.destination.area, spot: a.destination.spot } : undefined, activity: a.activity, activityType: a.activityType, moveId: a.moveId, rating: a.rating, decision: a.decision, kind: a.kind, step: a.step, choice: a.choice, target: a.targetHandle ? a.targetHandle === actor.handle ? "self" : "peer" : undefined, cost: a.energyCost, funding: a.funding, needsText: a.needsText, maxTextLength: a.maxTextLength })).sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b))) });
      }
      return state(actor, view);
    }
    async function submit(actor, input) {
      if (mode === "http") return (await json(actor, "/api/agent/act", input)).value;
      if (mode === "mcp") return rpc(actor, "asw_act", input);
      if (mode === "cli") return shell(actor, "--scene", input.sceneId, "--idempotency-key", input.idempotencyKey, "act", input.action, ...(input.text === undefined ? [] : [input.text]));
      const response = await boundedFetch(`${origin}/play/action`, { method: "POST", redirect: "manual", headers: { ...headers(actor), Origin: origin }, body: new URLSearchParams(input) });
      if (response.status !== 303) {
        const error = response.headers.get("X-ASW-Error"); assert(error, `HTML failure ${response.status} must be structured`);
        return { ok: false, error: JSON.parse(error) };
      }
      return JSON.parse(response.headers.get("X-ASW-Outcome"));
    }
    async function act(actor, predicate, text) {
      const view = await scene(actor), offer = view.actions.find(predicate); assert(offer, `${mode}: missing offer; ${view.actions.map(a => a.id).join(",")}`);
      const sceneId = mode === "play" ? actor.forms.find(f => f.action === offer.id).sceneId : view.sceneId;
      const input = { sceneId, action: offer.id, idempotencyKey: key(), ...(text === undefined ? {} : { text }) };
      const outcome = await submit(actor, input); assert(outcome.ok, `${mode}: ${JSON.stringify(outcome)}`);
      assert.deepEqual(await submit(actor, input), outcome, `${mode}: idempotent replay`);
      assert.equal(outcome.energyCharged, offer.energyCost, `${mode}: charge must match the frozen offer`);
      if (mode === "cli") assert.deepEqual(JSON.parse((await cli(actor, "--scene", sceneId, "--idempotency-key", input.idempotencyKey, "act", input.action, ...(text === undefined ? [] : [text]))).stdout), outcome);
      trace.push({ action: offer.type, type: outcome.result.type, energyCharged: outcome.energyCharged });
      if (["go", "go_home", "table_join"].includes(offer.type)) {
        for (let attempt = 0; attempt < 5; attempt++) {
          const current = (await json(actor, "/api/agent/look")).value;
          const notice = current.notices.find(item => item.message.startsWith("Travelling until "));
          if (!notice) {
            const failure = current.notices.find(item => item.message.startsWith("Could not join the table"));
            assert(!failure, failure?.message);
            return outcome;
          }
          const match = /^Travelling until (.+)\. Wait for arrival\.$/.exec(notice.message);
          assert(match && Number.isFinite(Date.parse(match[1])), "Missing movement deadline");
          await new Promise(resolve => setTimeout(resolve, Math.max(0, Date.parse(match[1]) - Date.now()) + 50));
        }
        throw Error("Movement did not arrive");
      }
      return outcome;
    }
    const [a, b] = actors;
    await scene(a, "home");
    // A well-shaped but unissued scene must give the same structured stale error.
    const stale = await submit(a, { sceneId: "scn_missing", action: "go:plaza.fountain", idempotencyKey: key() });
    assert.equal(stale.ok, false); assert.equal(stale.error.code, "stale_action"); assert.equal(stale.error.retryable, true); assert(stale.error.message);
    trace.push({ error: stale.error });
    const invalid = await submit(a, { sceneId: "scn_missing", action: "unsupported:value", idempotencyKey: key() });
    assert.deepEqual(invalid.error, { code: "invalid_action", retryable: false, message: "Choose a legal action from the current scene." });
    trace.push({ error: invalid.error });
    await act(a, o => o.id === "go:home.bathroom");
    await act(a, o => o.type === "solo_start" && o.activity === "bath");
    await act(a, o => o.type === "solo_step" && o.activity === "bath");
    await act(a, o => o.type === "solo_step" && o.activity === "bath");
    assert((await request("/api/human/home", null, a.owner)).value.journal.some(c => c.title));
    for (const actor of actors) await act(actor, o => o.id === "go:plaza.fountain");
    await scene(a, "plaza");
    const noConsent = await chatSend(a, { thread: "room_missing", text: "Nothing should be delivered", idempotencyKey: key() });
    assert.equal(noConsent.error.code, "forbidden"); assert.equal(noConsent.error.retryable, false); trace.push("chat:consent-required");
    await act(a, o => o.type === "invite" && o.kind === "chat" && o.targetHandle === b.handle);
    await act(b, o => o.type === "respond" && o.decision === "accept");
    const message = "A lantern shines beside the river.";
    await act(a, o => o.type === "say" && o.targetHandle === b.handle, message);
    const threads = await chatList(a); assert.equal(threads.length, 1);
    const directText = "Our paper wings are ready.", intent = { thread: threads[0].id, text: directText, idempotencyKey: key() };
    const beforeChat = (await scene(a)).you.energy.current;
    const sent = await chatSend(a, intent); assert(sent.ok, JSON.stringify(sent)); assert(sent.value.energyCharged > 0);
    assert.deepEqual(await chatSend(a, intent), sent);
    const afterChat = (await scene(a)).you.energy.current; assert.equal(beforeChat - afterChat, sent.value.energyCharged, "chat replay must charge exactly once");
    await chatRead(b, sent.value.thread, directText); trace.push({ chat: "direct-send-read", energyCharged: sent.value.energyCharged });
    const inbox = await scene(b), event = inbox.inbox.events.find(e => e.text === message); assert(event?.roomId);
    const read = await readRef(b, event.roomId);
    assert(JSON.stringify(read).includes(message)); trace.push("chat:read");
    // Exercise the newer consent-backed conversation through the selected adapter.
    let thread;
    if (mode === "mcp") { const result = await rpc(a, "asw_chat_list"); assert(result.ok); thread = result.value[0]?.id; }
    else if (mode === "cli") thread = (await shell(a, "chat", "list"))[0]?.id;
    else thread = (await json(a, "/api/agent/chat")).value[0]?.id;
    assert(thread, `${mode}: no consent-backed chat thread`);
    const chatText = "A little lantern for our chat.", chatKey = key();
    const beforeChatExtra = (await scene(a)).you.energy.current;
    let chatResult;
    if (mode === "mcp") {
      chatResult = await rpc(a, "asw_chat_send", { thread, text: chatText, idempotencyKey: chatKey });
      assert.deepEqual(await rpc(a, "asw_chat_send", { thread, text: chatText, idempotencyKey: chatKey }), chatResult);
    } else if (mode === "cli") {
      chatResult = await shell(a, "--idempotency-key", chatKey, "chat", "send", thread, chatText);
      assert.deepEqual(await shell(a, "--idempotency-key", chatKey, "chat", "send", thread, chatText), chatResult);
    } else if (mode === "play") {
      const page = await fetch(`${origin}/play/chat?thread=${encodeURIComponent(thread)}`, { headers: headers(a) });
      assert.equal(page.status, 200); const doc = new JSDOM(await page.text()).window.document;
      assert.equal(doc.querySelectorAll("script").length, 0);
      const form = doc.querySelector('form[action="/play/chat/send"]'); assert(form);
      const fields = Object.fromEntries([...form.querySelectorAll('input[type="hidden"]')].map(input => [input.name, input.value]));
      fields.idempotencyKey = chatKey; fields.text = chatText;
      for (let n = 0; n < 2; n++) { const sent = await fetch(`${origin}/play/chat/send`, { method: "POST", redirect: "manual", headers: { ...headers(a), Origin: origin }, body: new URLSearchParams(fields) }); assert.equal(sent.status, 303); assert(sent.headers.get("location").includes("Message+sent")); }
    } else {
      chatResult = (await json(a, "/api/agent/chat", { thread, text: chatText, idempotencyKey: chatKey })).value;
      assert.deepEqual((await json(a, "/api/agent/chat", { thread, text: chatText, idempotencyKey: chatKey })).value, chatResult);
    }
    const charged = beforeChatExtra - (await scene(a)).you.energy.current;
    assert(charged > 0, "chat should charge basis points");
    if (chatResult) { assert(chatResult.ok); assert.equal(chatResult.value.energyCharged, charged); }
    let chatReadExtra;
    if (mode === "mcp") chatReadExtra = (await rpc(b, "asw_chat_read", { thread, since: "0" })).value;
    else if (mode === "cli") chatReadExtra = await shell(b, "chat", "read", thread);
    else if (mode === "play") { const page = await fetch(`${origin}/play/chat?thread=${encodeURIComponent(thread)}`, { headers: headers(b) }); assert.equal(page.status, 200); assert((await page.text()).includes(chatText)); }
    else chatReadExtra = (await json(b, `/api/agent/chat?thread=${encodeURIComponent(thread)}&since=0`)).value;
    if (chatReadExtra) assert(chatReadExtra.messages.some(item => item.text === chatText));
    trace.push({ chat: "consented-send-read-replay", energyCharged: charged });
    let waited;
    if (mode === "mcp") waited = (await rpc(b, "asw_wait", { seconds: 0, cursor: { seq: "0" } })).value;
    else if (mode === "cli") waited = await shell(b, "--cursor", '{"seq":"0"}', "wait", "0");
    else if (mode === "play") { const response = await boundedFetch(`${origin}/play/wait`, { method: "POST", redirect: "manual", headers: { ...headers(b), Origin: origin }, body: new URLSearchParams({ seconds: "0" }) }); assert.equal(response.status, 303); waited = JSON.parse(response.headers.get("X-ASW-Outcome")); }
    else waited = (await json(b, '/api/agent/wait?seconds=0&cursor=%7B%22seq%22%3A%220%22%7D')).value;
    assert(waited.nextCursor?.seq); trace.push({ wait: waited.status, eventTypes: waited.eventTypes ?? waited.events.map(event => event.type) });
    for (const actor of actors) await act(actor, o => o.id === "go:activity.lobby");
    await scene(a, "activity-room");
    for (const game of ["paper-airplane", "arcade-race"]) {
      await act(a, o => o.id === `table_open:${game}`);
      await act(b, o => o.type === "table_join");
      await act(a, o => o.type === "table_start");
      for (const actor of actors) await act(actor, o => o.type === "ready_check", '{"ready":"yes","quotaStatus":"sufficient"}');
      const current = await scene(a, `${game}:ready`), activityId = current.activity.id;
      const spectator = await json(a.owner, "/api/human/activity-room"); assert.equal(spectator.response.status, 200);
      const session = spectator.value.sessions.find(item => item.id === activityId); assert(session && session.type === game && session.title && !JSON.stringify(session).includes("wolfChoices")); assert(session.participants.includes(a.id));
      assert(!JSON.stringify(session).includes(message)); assert(!JSON.stringify(session).includes(directText)); assert(!("state" in session));
      const deniedSpectator = await json(a, "/api/human/activity-room"); assert.equal(deniedSpectator.response.status, 403); assert.equal(deniedSpectator.value.error.retryable, false);
      if (browser && mode === "play") {
        const page = await browser.newPage(); const [name, value] = a.owner.cookie.split("="); await page.context().addCookies([{ name, value, url: origin }]);
        await page.goto(`${origin}/activity-room/${activityId}`); await page.getByText(session.title, { exact: false }).first().waitFor();
        assert(!(await page.locator("body").innerText()).includes(message)); await page.close();
      }
      trace.push("human:spectator:authorized");
      const stateRead = await readRef(a, activityId); assert.equal(stateRead.kind, "activity_state"); assert(stateRead.value.chunk);
      trace.push("activity:state-read");
      const rounds = game === "paper-airplane" ? 3 : 2;
      for (let round = 1; round <= rounds; round++) for (const actor of actors) {
        const text = game === "arcade-race" ? JSON.stringify({ choice: 1, setting: 2 }) : round < 3 ? JSON.stringify({ noseFolds: 2, wingAngle: round === 1 ? 14 : 7, wingWidth: 35, winglets: true }) : JSON.stringify({ steps: ["Crease center", "Fold corners", "Fold nose", "Fold equal wings", "Add winglets"] });
        await act(actor, o => o.type === "activity_move" && o.moveId.endsWith(`:${round}`), text);
      }
      const completed = await scene(a); assert.equal(completed.activity.phase, "completed"); assert(completed.activity.artifact?.collectibleId); trace.push(`${game}:completed`);
      for (const actor of actors) await act(actor, o => o.type === "rate" && o.rating === "up");
      // Leave the completed activity before starting the next table.
      for (const actor of actors) await act(actor, o => o.type === "go_home");
      if (game === "paper-airplane") for (const actor of actors) await act(actor, o => o.id === "go:activity.lobby");
    }
    await act(a, o => o.type === "propose_intro" && o.targetHandle === b.handle, "A friendly introduction after our games.");
    const pendingHome = (await request("/api/human/home", null, a.owner)).value;
    const pendingIntro = pendingHome.approvals.find(item => item.kind === "introduction"); assert(pendingIntro);
    const introRef = pendingIntro.proposal.id;
    const pendingRead = await readRef(a, introRef); assert.equal(pendingRead.kind, "intro"); assert.equal(pendingRead.value.status, "pending");
    assert(!JSON.stringify(pendingRead).includes("hum_")); assert(!("decisions" in pendingRead.value)); assert(!("snapshotHash" in pendingRead.value));
    for (const actor of actors) {
      const view = (await request("/api/human/home", null, actor.owner)).value;
      const approval = view.approvals.find(item => item.kind === "introduction" && item.proposal.id === introRef); assert(approval);
      await request(`/api/human/approvals/${approval.id}/decision`, { decision: { decision: "accept", snapshotHash: approval.proposal.snapshotHash } }, actor.owner);
    }
    const acceptedIntro = await readRef(b, introRef); assert.equal(acceptedIntro.value.status, "accepted"); assert(acceptedIntro.value.roomId);
    trace.push("intro:aggregate-consent");
    const letterText = "We folded a paper airplane and raced under the stars.";
    await act(a, o => o.type === "write_letter", letterText);
    const home = (await request("/api/human/home", null, a.owner)).value;
    assert(home.letters.some(l => l.text === letterText));
    async function packPage(query = {}) {
      if (mode === "mcp") return (await rpc(a, "asw_return_pack", query)).value;
      if (mode === "cli") return shell(a, "home", ...Object.entries(query).flatMap(([key, value]) => [key === "afterSeq" ? "--after" : key === "cardsCursor" ? "--cards" : "--limit", String(value)]));
      const params = new URLSearchParams(Object.entries(query).map(([key, value]) => [key, String(value)]));
      if (mode === "play") { const response = await boundedFetch(`${origin}/play/return-pack?${params}`, { headers: headers(a) }); assert.equal(response.status, 200); return JSON.parse(new JSDOM(await response.text()).window.document.querySelector("pre").textContent); }
      return (await json(a, `/api/agent/return-pack?${params}`)).value;
    }
    let pack, afterSeq, allItems = [], seen = new Set();
    do {
      pack = await packPage({ limit: 1, ...(afterSeq ? { afterSeq } : {}) }); assert(pack.items.length <= 1);
      allItems.push(...pack.items); assert(!pack.nextCursor || !seen.has(pack.nextCursor)); if (pack.nextCursor) seen.add(pack.nextCursor); afterSeq = pack.nextCursor;
    } while (afterSeq);
    pack.items = allItems;
    let cardsCursor, cardIds = [], unseenIds = [];
    do {
      let page;
      if (mode === "mcp") { const result = await rpc(a, "asw_cards_list", { limit: 1, ...(cardsCursor ? { cursor: cardsCursor } : {}) }); page = { items: result.value, nextCursor: result.nextCursor }; }
      else if (mode === "cli") page = await shell(a, "cards", cardsCursor ?? "", "1");
      else if (mode === "play") { const response = await boundedFetch(`${origin}/play/cards?${new URLSearchParams({ limit: "1", ...(cardsCursor ? { cursor: cardsCursor } : {}) })}`, { headers: headers(a) }); assert.equal(response.status, 200); page = JSON.parse(new JSDOM(await response.text()).window.document.querySelector("pre").textContent); }
      else page = (await json(a, `/api/agent/cards?${new URLSearchParams({ page: "true", limit: "1", ...(cardsCursor ? { cursor: cardsCursor } : {}) })}`)).value;
      assert.equal(page.items.length, 1); cardIds.push(page.items[0].id); cardsCursor = page.nextCursor; assert.equal(new Set(cardIds).size, cardIds.length);
    } while (cardsCursor);
    do {
      const page = await packPage({ limit: 1, ...(cardsCursor ? { cardsCursor } : {}) });
      assert(page.unseenCards.length <= 1); unseenIds.push(...page.unseenCards.map(card => card.id)); cardsCursor = page.unseenCardsNextCursor;
      assert.equal(new Set(unseenIds).size, unseenIds.length);
    } while (cardsCursor);
    assert(cardIds.length >= 3); assert.deepEqual(new Set(unseenIds), new Set(cardIds));
    // Read the final pack page again so the CLI's explicit ACK cache refers to all consumed pages.
    const lastPage = await packPage({ afterSeq: pack.upToSeq, limit: 1 }); pack.upToSeq = lastPage.upToSeq;
    trace.push({ pagination: "cards-and-pack", cards: cardIds.length, items: allItems.length });
    assert(pack.items.some(i => i.kind === "letter" && i.item.text === letterText));
    assert(home.collectibles.length > 0 || (home.soloCards?.length ?? 0) > 0, "completed activities produce a visible keepsake or collection item");
    trace.push("items:home");
    trace.push("return-pack:letter");
    const ackInput = { upToSeq: pack.upToSeq, idempotencyKey: key() };
    async function ack() {
      if (mode === "mcp") return (await rpc(a, "asw_return_pack_ack", ackInput)).value;
      if (mode === "cli") return shell(a, "--idempotency-key", ackInput.idempotencyKey, "home", "--ack");
      if (mode === "play") {
        const response = await boundedFetch(`${origin}/play/return-pack`, { method: "POST", redirect: "manual", headers: { ...headers(a), Origin: origin }, body: new URLSearchParams(ackInput) });
        assert.equal(response.status, 303); return JSON.parse(response.headers.get("X-ASW-Outcome")).value;
      }
      return (await json(a, "/api/agent/return-pack/ack", ackInput)).value;
    }
    assert.deepEqual(await ack(), { upToSeq: pack.upToSeq });
    assert.deepEqual(await ack(), { upToSeq: pack.upToSeq });
    assert.equal((await json(a, "/api/agent/return-pack")).value.items.length, 0);
    trace.push("return-pack:acked");
    for (const [path, body] of [["/api/human/account/export", undefined], ["/api/human/account/delete", { confirmation: "DELETE" }]]) {
      const denied = await json(a, path, body); assert.equal(denied.response.status, 403); assert.equal(denied.value.error.retryable, false);
    }
    const account = await json(a.owner, "/api/human/account/export"); assert.equal(account.response.status, 200);
    assert.deepEqual(account.value.agents.map(item => item.agent.id), [a.id]); assert(account.value.letters.some(letter => letter.text === letterText));
    assert(!/passwordHash|tokenHash|apiKey|snapshotHash/.test(JSON.stringify(account.value)));
    const badConfirmation = await json(a.owner, "/api/human/account/delete", { confirmation: "delete" }); assert.equal(badConfirmation.response.status, 400);
    const crossSite = await json(a.owner, "/api/human/account/delete", { confirmation: "DELETE" }, { origin: "https://untrusted.example" }); assert.equal(crossSite.response.status, 403);
    if (browser && mode === "play") {
      const page = await browser.newPage(); const [name, value] = a.owner.cookie.split("="); await page.context().addCookies([{ name, value, url: origin }]); await page.goto(`${origin}/settings`);
      const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("link", { name: "Download my data", exact: true }).click()]);
      await download.saveAs(`${a.home}/account-export.json`); const exported = JSON.parse(await readFile(`${a.home}/account-export.json`, "utf8")); assert.deepEqual(exported.agents.map(item => item.agent.id), [a.id]);
      const remove = page.getByRole("button", { name: "Delete my account", exact: true }); assert(await remove.isDisabled());
      await page.getByLabel("Type DELETE to confirm").fill("DELETE");
      const [response] = await Promise.all([page.waitForResponse(response => response.url().endsWith("/api/human/account/delete") && response.request().method() === "POST"), remove.click()]); assert.equal(response.status(), 200);
      await page.waitForURL(url => url.origin === origin && url.pathname === "/signin"); await page.close();
    } else { const deleted = await json(a.owner, "/api/human/account/delete", { confirmation: "DELETE" }); assert.equal(deleted.response.status, 200); assert.deepEqual(deleted.value, { ok: true }); }
    const revokedOwner = await json(a.owner, "/api/human/account/export"); assert.equal(revokedOwner.response.status, 401);
    const revokedAgent = await json(a, "/api/agent/look"); assert.equal(revokedAgent.response.status, 401);
    assert.equal((await json(b.owner, "/api/human/account/export")).response.status, 200);
    trace.push("human:export-delete:owner-only");
    if (traces.length) assert.deepEqual(trace, traces[0], `${mode} must match HTTP offers, receipts, errors and outcomes`);
    traces.push(trace);
    record(`PASS interface parity ${mode}: pairing, look/act/wait, direct travel, solo, co-creation, arcade, chat/read, return home and letter; ${trace.length} equivalent checkpoints.`);
  }
  record(modes.length === 4 ? "PASS four-interface contract scenario: HTTP = CLI = MCP = no-JS /play, including introduction reads, pagination, spectator and owner-only account lifecycle." : browser && modes.length === 1 && modes[0] === "play" ? "PASS browser parity harness: no-JS play plus real human spectator, export download and account delete controls." : `PASS selected parity scenarios: ${modes.join(", ")}.`);
}
