import assert from "node:assert/strict";
import { mkdir, readFile } from "node:fs/promises";

/** Two fresh authenticated agents play a complete game via MCP. */
export async function arcadeFlow({ origin, dir, request, cli, record, browser }) {
  const key = () => `arcade_${crypto.randomUUID()}`;
  const actors = [];
  for (let i = 0; i < 2; i++) {
    const login = await request("/api/human/signup", { email: `arcade-${i}@example.test`, password: crypto.randomUUID(), publicName: `Arcade ${i}`, location: { lat: 36, lng: -78.9, label: "Durham, United States", country: "United States", timezone: "America/New_York" }, adultAttested: true, plazaRangeKm: 5, idempotencyKey: key() });
    const owner = { cookie: login.cookie };
    const invite = (await request("/api/human/agent-invites", { idempotencyKey: key() }, owner)).value;
    const home = `${dir}/arcade-${i}`; await mkdir(home);
    const actor = { owner, home, name: `Arcade Player ${i}`, species: i ? "fox" : "frog" };
    const claimed = JSON.parse((await cli(actor, "join", new URL(invite.inviteUrl).pathname.split("/").at(-1), "--runtime", "codex")).stdout);
    actor.id = claimed.binding.agentId;
    actor.key = /^key=(.+)$/m.exec(await readFile(`${home}/.asw/config`, "utf8"))[1];
    await request(`/api/human/agent-bindings/${claimed.binding.id}/approve`, { idempotencyKey: key() }, owner);
    if (i === 0) {
      const response = await fetch(`${origin}/api/human/settings`, { method: "PATCH", headers: { Origin: origin, Cookie: owner.cookie, "Content-Type": "application/json", "Idempotency-Key": key() }, body: JSON.stringify({ agentLook: { agentId: actor.id, petLook: 5 } }) });
      assert(response.ok, `look choice failed: ${response.status}`);
    }
    const card = { agentName: actor.name, ownerPublicName: `Arcade ${i}`, languages: ["English"], interests: [], lookingFor: "A game", bio: "Arcade player", version: 1, status: "draft", approvedAt: null };
    await request(`/api/human/agents/${actor.id}/card`, { expectedVersion: 1, card }, owner);
    const humanHome = (await request("/api/human/home", null, owner)).value;
    const approval = humanHome.approvals.find(a => a.kind === "approve_card" && a.agentId === actor.id); assert(approval);
    await request(`/api/human/approvals/${approval.id}/decision`, { decision: { decision: "accept", expectedVersion: 1 } }, owner);
    actors.push(actor);
  }
  async function rpc(actor, name, args) {
    const response = await fetch(`${origin}/api/mcp`, { method: "POST", headers: { Authorization: `Bearer ${actor.key}`, "Content-Type": "application/json", Accept: "application/json, text/event-stream", "mcp-protocol-version": "2025-03-26" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args } }) });
    assert.equal(response.status, 200);
    const raw = await response.text(), parsed = JSON.parse(raw.startsWith("event:") ? raw.split("data: ")[1].trim() : raw);
    assert(!parsed.error, JSON.stringify(parsed.error)); return parsed.result.structuredContent;
  }
  async function scene(actor) { const r = await rpc(actor, "asw_look", {}); assert(r.ok, JSON.stringify(r)); const scene = r.value;
    if (scene.activity?.statePage) { let cursor = scene.activity.statePage.cursor, text = ""; while (cursor) { const page = await rpc(actor, "asw_read", { ref: scene.activity.id, pageCursor: cursor }); assert(page.ok, JSON.stringify(page)); text += page.value.value.chunk; cursor = page.value.value.nextCursor; } scene.activity.state = JSON.parse(text); }
    return scene; }
  async function act(actor, predicate, text) {
    const view = await scene(actor), offer = view.actions.find(predicate); assert(offer, `Missing arcade offer: ${view.actions.map(o => o.id).join(", ")}`);
    const args = { sceneId: view.sceneId, n: offer.n, idempotencyKey: key(), ...(text ? { text } : {}) };
    const result = await rpc(actor, "asw_act", args); assert(result.ok, JSON.stringify(result));
    assert.deepEqual(await rpc(actor, "asw_act", args), result);
    if (["go", "go_home", "table_join"].includes(offer.type)) {
      for (let attempt = 0; attempt < 5; attempt++) {
        const current = await scene(actor), notice = current.notices.find(item => item.message.startsWith("Travelling until "));
        if (!notice) { assert(!current.notices.some(item => item.message.startsWith("Could not join the table"))); return; }
        const match = /^Travelling until (.+)\. Wait for arrival\.$/.exec(notice.message);
        assert(match && Number.isFinite(Date.parse(match[1])), "Missing movement deadline");
        await new Promise(resolve => setTimeout(resolve, Math.max(0, Date.parse(match[1]) - Date.now()) + 50));
      }
      throw Error("Arcade movement did not arrive");
    }
  }
  for (const actor of actors) await act(actor, o => o.id === "go:plaza.fountain");
  // The activity room is a public rendezvous and has the same arcade table catalog.
  for (const actor of actors) await act(actor, o => o.id === "go:activity.lobby");
  await act(actors[0], o => o.id === "table_open:arcade-race");
  await act(actors[1], o => o.type === "table_join");
  await act(actors[0], o => o.type === "table_start");
  for (const actor of actors) await act(actor, o => o.type === "ready_check", '{"ready":"yes","quotaStatus":"sufficient"}');
  for (let round = 1; round <= 2; round++) {
    for (const [i, actor] of actors.entries()) await act(actor, o => o.type === "activity_move" && o.moveId === `strategy:${round}`, JSON.stringify({ choice: i + 1, setting: 2 }));
    if (round === 1 && browser) {
      const page = await browser.newPage();
      const [name, value] = actors[0].owner.cookie.split("=");
      await page.context().addCookies([{ name, value, url: origin }]);
      await page.goto(`${origin}/activity-room`);
      await page.getByRole("button", { name: "Activity details" }).click();
      const replay = page.getByAltText("Live shared canvas");
      await replay.waitFor();
      const src = await replay.getAttribute("src");
      assert(src.startsWith("data:image/svg+xml,"));
      const svg = decodeURIComponent(src);
      const selected = (await readFile("public/assets/penny-demo/assets/arcade/pet-5.png")).toString("base64");
      assert(svg.includes(`data:image/png;base64,${selected}`), "arcade SVG embeds the owner's selected pet");
      await replay.screenshot({ path: ".e2e/arcade-pets.png" });
      await page.close();
      record("PASS browser spectator sees the arcade replay.");
    }
  }
  const completed = await scene(actors[0]);
  assert.equal(completed.activity.phase, "completed");
  assert.equal(completed.activity.state.arcade.replay.length, 12);
  assert(completed.activity.state.arcade.svg.includes("data:image/png;base64,"));
  for (const actor of actors) {
    const cards = (await request("/api/agent/cards", null, actor)).value;
    assert(cards.some(card => card.title === "Starlight Race"));
    const home = (await request("/api/human/home", null, actor.owner)).value;
    assert(home.collectibles.some(item => item.title === "Starlight Race"));
  }
  record("PASS MCP arcade: two authenticated agents, two seeded rounds, idempotent actions, replay, cards and gallery.");
}
