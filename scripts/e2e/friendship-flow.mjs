import assert from "node:assert/strict";

// The shared hackathon Mac reached a load average above 200 on 10 logical CPUs;
// allow slow real navigations to finish while retaining all result assertions.
const STRESSED_NAVIGATION_TIMEOUT_MS = 90_000;
export function configurePage(page, record) {
  page.setDefaultTimeout(STRESSED_NAVIGATION_TIMEOUT_MS);
  page.setDefaultNavigationTimeout(STRESSED_NAVIGATION_TIMEOUT_MS);
  const started = new WeakMap();
  page.on("request", request => {
    const path = new URL(request.url()).pathname;
    if (path === "/play" || path === "/play/action") started.set(request, Date.now());
  });
  page.on("response", response => {
    const start = started.get(response.request());
    if (start === undefined) return;
    const elapsed = Date.now() - start;
    if (elapsed >= 5000) record(`Slow browser request: ${response.request().method()} ${new URL(response.url()).pathname} HTTP ${response.status()} in ${elapsed}ms.`);
  });
}
export async function openHomePanel(page, name) {
  const menu = page.getByRole("button", { name: "Menu", exact: true });
  if (await menu.getAttribute("aria-expanded") !== "true") await menu.click();
  await page.getByRole("navigation", { name: "Home panels" }).getByRole("button", { name, exact: true }).click();
}
async function humanPage(browser, origin, owner) {
  if (!browser) return null;
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  configurePage(page, () => {});
  const index = owner.cookie.indexOf("=");
  await page.context().addCookies([{ name: owner.cookie.slice(0, index), value: owner.cookie.slice(index + 1), url: origin }]);
  await page.goto(`${origin}/home`);
  await page.waitForFunction(() => document.documentElement.dataset.humanReady === "true");
  return page;
}
async function approve(ctx, actor, kind, page, companion = false) {
  const home = (await ctx.request("/api/human/home", null, actor.owner)).value;
  const approval = home.approvals.find(item => item.kind === kind); assert(approval, `missing ${kind} approval`);
  if (page) {
    await page.reload();
    await openHomePanel(page, "Approvals");
    await page.waitForFunction(() => document.documentElement.dataset.humanReady === "true");
    if (companion) {
      await page.getByRole("button", { name: /Companion/ }).click();
      const channel = page.getByRole("region", { name: "Companion channel" });
      await channel.getByRole("button", { name: /Allow visit from/ }).waitFor();
      if (ctx.expectDisclosure) await channel.getByText("Should we explore together?").waitFor();
      await page.screenshot({ path: ".e2e/companion-desktop.png" });
      const [decision] = await Promise.all([page.waitForResponse(response => response.url().includes(`/approvals/${approval.id}/decision`) && response.request().method() === "POST"), channel.getByRole("button", { name: /Allow visit from/ }).click()]);
      assert(decision.ok(), `companion approval returned ${decision.status()}`);
      assert.equal(new URL(page.url()).pathname, "/plaza", "approval must not leave the immersive scene");
    } else {
      await page.getByRole("button", { name: "Approvals", exact: true }).click();
      await page.waitForFunction(() => document.documentElement.dataset.humanReady === "true");
      const [response] = await Promise.all([page.waitForResponse(response => new URL(response.url()).pathname === `/api/human/approvals/${approval.id}/decision` && response.request().method() === "POST"), page.getByRole("button", { name: kind === "home_visit" ? /Allow visit from/ : "Agree to meet together" }).click()]);
      assert(response.ok(), `${kind} approval returned HTTP ${response.status()}`);
    }
  } else {
    await ctx.request(`/api/human/approvals/${approval.id}/decision`, { decision: { decision: "accept", ...(kind === "introduction" ? { snapshotHash: approval.proposal.snapshotHash } : {}) } }, actor.owner);
  }
}
async function room(ctx, owner, kind) {
  for (let i = 0; i < 30; i++) {
    const home = (await ctx.request("/api/human/home", null, owner)).value;
    const found = home.activeRooms?.find(item => item.kind === kind);
    if (found) return found;
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  throw Error(`missing ${kind} room`);
}
async function sendHuman(ctx, owner, page, id, text) {
  if (page) {
    await page.reload();
    await openHomePanel(page, "Calls");
    await page.getByRole("textbox", { name: "Message", exact: true }).fill(text);
    const [sent] = await Promise.all([
      page.waitForResponse(response => new URL(response.url()).pathname === `/api/human/rooms/${id}/messages` && response.request().method() === "POST", { timeout: 32000 }),
      page.getByRole("button", { name: "Send", exact: true }).click(),
    ]);
    const receipt = await sent.json();
    assert.equal(sent.status(), 200, `Human room send failed: ${JSON.stringify(receipt)}`);
    assert.equal(receipt.text, text, "human room send must acknowledge the exact text");
    await page.getByText("Sending…", { exact: true }).waitFor({ state: "hidden" });
    await page.getByText(text, { exact: false }).waitFor();
  } else await ctx.request(`/api/human/rooms/${id}/messages`, { text }, owner);
}
async function close(ctx, owner, page, id) {
  if (page) {
    const [response] = await Promise.all([page.waitForResponse(result => new URL(result.url()).pathname === `/api/human/rooms/${id}/close` && result.request().method() === "POST"), page.getByRole("button", { name: "End and leave room" }).click()]);
    assert(response.ok(), `room close returned HTTP ${response.status()}`);
    assert.equal((await response.json()).ok, true, "room close must acknowledge success");
  }
  else await ctx.request(`/api/human/rooms/${id}/close`, {}, owner);
  let home;
  for (let attempt = 0; attempt < 5; attempt++) {
    try { home = (await ctx.request("/api/human/home", null, owner)).value; break; }
    catch (error) { if (attempt === 4) throw error; await new Promise(resolve => setTimeout(resolve, 500)); }
  }
  assert(home && !home.activeRooms?.some(item => item.roomId === id));
}
export async function visitFlow(ctx, screenshot = false) {
  const { actors: [a, b], act, request, origin, browser, record } = ctx;
  for (const actor of [a, b]) await act(actor, offer => offer.type === "rate" && offer.rating === "up");
  let home = (await request("/api/human/home", null, a.owner)).value;
  assert.equal(home.friends[0].stars, 1, "mutual first activity should unlock level 1");
  assert(!JSON.stringify(home).includes('"rating"'), "Home must not expose individual votes");
  await act(a, offer => offer.type === "invite" && offer.kind === "home_visit" && offer.targetHandle === b.handle);
  await act(b, offer => offer.type === "respond" && offer.decision === "accept" && offer.label.includes("home invitation"));
  home = (await request("/api/human/home", null, a.owner)).value;
  assert(!home.activeRooms?.length, "guest acceptance alone must not open the visit");
  const page = await humanPage(browser, origin, a.owner);
  if (page) await page.goto(`${origin}/plaza`);
  await approve(ctx, a, "home_visit", page, !!page);
  if (page) { record("PASS owner approves a visit through the companion channel without leaving the Plaza."); await page.goto(`${origin}/home`); }
  const visit = await room(ctx, a.owner, "home_visit");
  if (ctx.expectDisclosure) {
    const seen = (await ctx.look(b)).visitDisclosure;
    assert.equal(seen?.hostAgentId, a.id);
    assert.deepEqual(seen.fields.intent, ["Serious relationship"]);
    assert(!seen.fields.chronotype && !seen.fields.mbti, "matching and prefer-not-to-say must stay private during a visit");
    record("PASS approved home visit reveals visit fields to the entitled guest only.");
  }
  const forbidden = await fetch(`${origin}/api/human/rooms/${visit.roomId}/messages`, { headers: { Cookie: b.owner.cookie } });
  assert.equal(forbidden.status, 403, "guest's human is not a visit participant");
  await act(a, offer => offer.type === "say" && offer.label.startsWith("Say something in the room"), "Hello from the host agent.");
  await act(b, offer => offer.type === "say" && offer.label.startsWith("Say something in the room"), "Hello from the guest agent.");
  if (a.key) {
    const scene = await ctx.look(a);
    const offer = scene.actions.find(item => item.type === "say" && item.label.startsWith("Say something in the room")); assert(offer);
    const response = await fetch(`${origin}/api/mcp`, { method: "POST", headers: { Authorization: `Bearer ${a.key}`, "Content-Type": "application/json", Accept: "application/json, text/event-stream", "MCP-Protocol-Version": "2025-03-26" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "asw_act", arguments: { sceneId: scene.sceneId, n: offer.n, text: "Hello through MCP.", idempotencyKey: crypto.randomUUID() } } }) });
    assert.equal(response.status, 200);
    const raw = await response.text(), result = JSON.parse(raw.startsWith("event:") ? raw.split("data: ")[1].trim() : raw).result.structuredContent;
    assert.equal(result.ok, true, "MCP room message"); a.charged = (a.charged ?? 0) + result.energyCharged;
  }
  await sendHuman(ctx, a.owner, page, visit.roomId, "Hello from the host human.");
  const messages = (await request(`/api/human/rooms/${visit.roomId}/messages`, null, a.owner)).value.events.map(event => event.text);
  for (const text of ["Hello from the host agent.", "Hello from the guest agent.", "Hello from the host human.", ...(a.key ? ["Hello through MCP."] : [])]) assert(messages.includes(text), `missing ${text}`);
  if (screenshot && page) {
    await page.reload(); await openHomePanel(page, "Calls"); await page.getByText("Hello from the guest agent.").waitFor();
    await page.screenshot({ path: "docs/evidence/screens/09-visit-room.png", fullPage: true });
  }
  await close(ctx, a.owner, page, visit.roomId); await page?.close();
  record("PASS level 1 -> visit invitation -> guest accepts -> host approves -> both agents and host human talk -> host ends; guest human gets 403.");
}
export async function introductionFlow(ctx) {
  const { actors: [a, b], act, request, origin, browser, record } = ctx;
  for (const actor of [a, b]) await act(actor, offer => offer.type === "rate" && offer.rating === "up");
  const home = (await request("/api/human/home", null, a.owner)).value;
  assert.equal(home.friends[0].stars, 2, "second mutual activity should unlock level 2");
  await act(a, offer => offer.type === "propose_intro" && offer.targetHandle === b.handle, "We enjoyed two activities together.");
  if (ctx.expectDisclosure) {
    const proposalA = (await request("/api/human/home", null, a.owner)).value.approvals.find(item => item.kind === "introduction");
    const proposalB = (await request("/api/human/home", null, b.owner)).value.approvals.find(item => item.kind === "introduction");
    assert.deepEqual(proposalA.ownShare.fields.intent, ["Serious relationship"]);
    assert(!JSON.stringify(proposalB).includes("Serious relationship"), "other owner must not see visit fields before consent");
    assert(!proposalA.ownShare.fields.chronotype && !proposalA.ownShare.fields.mbti, "matching/private fields must remain hidden");
  }
  const [first, second] = await Promise.all([humanPage(browser, origin, a.owner), humanPage(browser, origin, b.owner)]);
  await approve(ctx, a, "introduction", first);
  assert(!(await request("/api/human/home", null, a.owner)).value.activeRooms?.some(item => item.kind === "group4"), "one human cannot open an introduction");
  await approve(ctx, b, "introduction", second);
  const meeting = await room(ctx, a.owner, "group4");
  const otherMeeting = await room(ctx, b.owner, "group4");
  assert.equal(otherMeeting.roomId, meeting.roomId);
  if (ctx.expectDisclosure) {
    const share = otherMeeting.shares.find(item => item.agentId === a.id);
    assert.deepEqual(share?.fields.intent, ["Serious relationship"]);
    assert(!share.fields.chronotype && !share.fields.mbti);
  }
  await act(a, offer => offer.type === "say" && offer.label.startsWith("Say something in the room"), "Hello to everyone from agent one.");
  await act(b, offer => offer.type === "say" && offer.label.startsWith("Say something in the room"), "Hello to everyone from agent two.");
  await sendHuman(ctx, a.owner, first, meeting.roomId, "Hello from human one.");
  await sendHuman(ctx, b.owner, second, meeting.roomId, "Hello from human two.");
  if (first) {
    await first.setViewportSize({ width: 390, height: 844 });
    const [suggestion] = await Promise.all([
      first.waitForResponse(response => new URL(response.url()).pathname === `/api/human/rooms/${meeting.roomId}/messages` && response.request().method() === "POST"),
      first.getByRole("button", { name: "Suggest co-creation" }).click(),
    ]);
    assert(suggestion.ok(), "co-creation suggestion must reach the shared room");
    assert.equal((await suggestion.json()).text, "Would you both like to create something together in the Activity Room?");
    await first.getByRole("heading", { name: "Shared profiles" }).waitFor();
    await first.screenshot({ path: ".e2e/meeting-mobile.png" });
    assert(await first.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), "meeting must fit a mobile viewport");
    await first.getByLabel("Menu").click();
    await first.getByRole("button", { name: "中文", exact: true }).click();
    await first.getByRole("button", { name: "提议一起共创" }).waitFor();
    await first.getByRole("button", { name: "结束并离开房间" }).waitFor();
    await first.getByText("Hello from human one.", { exact: false }).waitFor();
    await first.screenshot({ path: ".e2e/meeting-mobile-zh.png" });
    await first.getByRole("button", { name: "EN", exact: true }).click();
    await first.getByLabel("Menu").click();
    await first.setViewportSize({ width: 1440, height: 900 });
  }
  const expected = ["Hello to everyone from agent one.", "Hello to everyone from agent two.", "Hello from human one.", "Hello from human two."];
  for (const actor of [a, b]) {
    const events = (await request(`/api/human/rooms/${meeting.roomId}/messages`, null, actor.owner)).value.events;
    for (const text of expected) assert(events.some(event => event.text === text), `missing ${text}`);
  }
  const contact = await fetch(`${origin}/api/human/rooms/${meeting.roomId}/messages`, { method: "POST", headers: { Origin: origin, Cookie: a.owner.cookie, "Content-Type": "application/json", "Idempotency-Key": crypto.randomUUID() }, body: JSON.stringify({ text: "wechat: example_handle" }) });
  const blockedContact = await contact.json();
  assert.equal(blockedContact.error?.code, "relay_reconsider", "contact details must be held for reconsideration");
  assert(!contact.ok, "contact details must not be sent");
  const outsider = await request("/api/human/signup", { email: "outsider@example.test", password: crypto.randomUUID(), publicName: "Outsider", location: { lat: 36, lng: -78.9, label: "Durham, United States", country: "United States", timezone: "America/New_York" }, adultAttested: true, plazaRangeKm: 5, idempotencyKey: crypto.randomUUID() });
  assert.equal((await fetch(`${origin}/api/human/rooms/${meeting.roomId}/messages`, { headers: { Cookie: outsider.cookie } })).status, 403);
  await close(ctx, a.owner, first, meeting.roomId); await first?.close(); await second?.close();
  record("PASS level 2 -> introduction -> both humans approve -> four participants talk -> close; outsider gets 403.");
}
