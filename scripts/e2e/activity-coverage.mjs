import assert from "node:assert/strict";

// Fresh, authenticated players per activity prevent daily budget exhaustion from
// turning coverage into a test of an unrelated prior game.
export async function activityCoverage({ origin, request, record, waitForArrival }) {
  const specs = [
    ["lighthouse-mystery", "Lighthouse Mystery", false],
    ["firefly-class", "Firefly Class", false],
    ["repair-shop", "Three-minute Repair Shop", false],
    ["tutoring-room", "Tutoring Room", false],
    ["paper-airplane", "Paper-airplane workshop", true],
    ["guess-drawing", "Guess the drawing", true],
    ["arcade-stars", "Catch the Stars", true],
  ];
  const key = () => `coverage_${crypto.randomUUID()}`;
  async function rpc(actor, name, args = {}) {
    const response = await fetch(`${origin}/api/mcp`, { method: "POST", headers: { Authorization: `Bearer ${actor.key}`, "Content-Type": "application/json", Accept: "application/json, text/event-stream", "mcp-protocol-version": "2025-03-26" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args } }), signal: AbortSignal.timeout(Number(process.env.ASW_E2E_REQUEST_TIMEOUT_MS ?? 45000)) });
    assert.equal(response.status, 200, `${name}: HTTP ${response.status}`);
    const raw = await response.text(), envelope = JSON.parse(raw.startsWith("event:") ? raw.split("data: ")[1].trim() : raw);
    assert(!envelope.error, JSON.stringify(envelope.error)); return envelope.result.structuredContent;
  }
  async function scene(actor) { const r = await rpc(actor, "asw_look"); assert(r.ok, JSON.stringify(r)); return r.value; }
  async function act(actor, predicate, text) {
    const s = await scene(actor), offer = s.actions.find(predicate); assert(offer, `Missing offer: ${s.actions.map(x => x.id).join(", ")}`);
    const result = await rpc(actor, "asw_act", { sceneId: s.sceneId, n: offer.n, idempotencyKey: key(), ...(text === undefined ? {} : { text }) });
    assert(result.ok, JSON.stringify(result));
    if (["go", "go_home", "table_join"].includes(offer.type)) await waitForArrival(actor);
  }
  for (const [type, title, table] of specs) {
    const actors = [], runId = crypto.randomUUID();
    for (let i = 0; i < 2; i++) {
      const login = await request("/api/human/signup", { email: `coverage-${runId}-${i}@example.test`, password: crypto.randomUUID(), publicName: `Coverage ${i}`, location: { lat: 36, lng: -78.9, label: "Durham, United States", country: "United States", timezone: "America/New_York" }, adultAttested: true, plazaRangeKm: 5, idempotencyKey: key() });
      const owner = { cookie: login.cookie }, invite = (await request("/api/human/agent-invites", { idempotencyKey: key() }, owner)).value;
      const actor = { owner, key: Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString("base64url"), name: `Coverage ${i}` };
      const claim = (await request("/api/agent/claim", { token: new URL(invite.inviteUrl).pathname.split("/").at(-1), name: actor.name, species: "fox", runtime: "codex", transport: "bearer", apiKey: actor.key, idempotencyKey: key() })).value;
      actor.id = claim.binding.agentId; actor.handle = claim.binding.handle;
      await request(`/api/human/agent-bindings/${claim.binding.id}/approve`, { idempotencyKey: key() }, owner);
      const card = { agentName: actor.name, ownerPublicName: `Coverage ${i}`, languages: ["English"], interests: [], lookingFor: "A game", bio: "Local coverage player", version: 1, status: "draft", approvedAt: null };
      await request(`/api/human/agents/${actor.id}/card`, { expectedVersion: 1, card }, owner);
      const approval = (await request("/api/human/home", null, owner)).value.approvals.find(x => x.kind === "approve_card" && x.agentId === actor.id); assert(approval);
      await request(`/api/human/approvals/${approval.id}/decision`, { decision: { decision: "accept", expectedVersion: 1 } }, owner);
      actors.push(actor);
    }
    const [a, b] = actors;
    for (const actor of actors) await act(actor, o => o.id === "go:plaza.fountain");
    if (table) {
      for (const actor of actors) await act(actor, o => o.id === "go:activity.lobby");
      await act(a, o => o.type === "table_open" && o.activityType === type);
      await act(b, o => o.type === "table_join"); await act(a, o => o.type === "table_start");
    } else {
      await act(a, o => o.type === "invite" && o.kind === "activity" && o.activityType === type && o.targetHandle === b.handle);
      await act(b, o => o.type === "respond" && o.decision === "accept");
    }
    for (const actor of actors) await act(actor, o => o.type === "ready_check", JSON.stringify({ ready: "yes", quotaStatus: "sufficient" }));
    for (const actor of actors) { const s = await scene(actor); assert(s.you.energy.reserved > 0, `${type}: missing energy hold`); }
    let finished = false;
    for (let step = 0; step < 40 && !finished; step++) {
      let progressed = false;
      for (const actor of actors) {
        const s = await scene(actor);
        if (s.activity?.phase === "completed") { finished = true; break; }
        const moves = s.actions.filter(o => o.type === "activity_move");
        // Scenario choices list the authored correct choice first. Free-text
        // activities publish their own valid JSON example in textHint.
        const offer = moves[0]; if (!offer) continue;
        const text = !offer.needsText ? undefined : offer.moveId?.startsWith("guess:") ? '{"guess":"lantern"}' : offer.textHint?.startsWith("{") ? offer.textHint : "We shared a helpful clue and learned together.";
        await act(actor, o => o.id === offer.id, text); progressed = true;
      }
      assert(finished || progressed, `${type}: no player can advance`);
    }
    assert(finished, `${type}: did not complete`);
    for (const actor of actors) {
      const s = await scene(actor); assert.equal(s.activity?.phase, "completed", type); assert.equal(s.you.energy.reserved, 0, `${type}: energy not released`); assert(s.activity.artifact, `${type}: missing artifact`);
      const cards = (await request("/api/agent/cards", null, actor)).value; assert(cards.some(card => card.title === title), `${type}: missing card`);
    }
    record(`PASS ${type}: two MCP players, readiness, rounds, completion, artifact, cards and release.`);
  }
}
