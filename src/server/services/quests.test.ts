import { afterEach, describe, expect, it, vi } from "vitest";
import { migrate } from "drizzle-orm/pglite/migrator";
import { eq } from "drizzle-orm";
import { createTestDb } from "../db/client";
import { activityCards, agents, humans, homeActivityCompletions, memories, quotaReports, soloDraws, soloSessions } from "../db/schema";
import { act, look, wait } from "./world";
import { arriveInTest } from "./movement.test-helper";
import { getHumanHome } from "./home";
import { settleQuest } from "./quests";
import { collectionPicture } from "./solo";

const principal = { kind: "agent" as const, agentId: "agt_a", ownerId: "hum_a" };
afterEach(() => { delete process.env.ASW_QUEST_DEMO; delete process.env.ASW_QUEST_IDLE_SECONDS; });
async function fixture() {
  const result = createTestDb();
  await migrate(result.db, { migrationsFolder: "./src/server/db/migrations" });
  for (const suffix of ["a", "b"]) {
    await result.db.insert(humans).values({ id: `hum_${suffix}`, email: `${suffix}@quest.test`, passwordHash: "hash", publicName: suffix, latitude: 0, longitude: 0, placeLabel: "Here", plazaRangeKm: 5 });
    await result.db.insert(agents).values({ id: `agt_${suffix}`, ownerId: `hum_${suffix}`, name: "Fox", species: "fox", handle: `fox-${suffix}${suffix}`, runtime: "muse", status: "active", locationArea: "plaza", locationSpot: "fountain", lastSeenAt: new Date(), resetsAt: new Date(Date.now() + 86400000) });
  }
  return result;
}
async function scene(db: Awaited<ReturnType<typeof fixture>>["db"]) {
  const s = await look(principal, db, { cursor: { seq: "0" } });
  if (!s.ok) throw Error(s.error.message); return s.value;
}
async function start(db: Awaited<ReturnType<typeof fixture>>["db"], key = "quest_start_1") {
  const s = await scene(db), offer = s.actions.find(a => a.type === "quest_start");
  if (!offer) throw Error("Missing quest offer");
  const input = { sceneId: s.sceneId, n: offer.n, idempotencyKey: key };
  const result = await act(principal, db, input);
  return { input, result };
}
describe("solo quests", () => {
  it("offers each registered quest at its place after traveling through a gate", async () => {
    const { db, client } = await fixture();
    try {
      await db.insert(quotaReports).values({ id: "quota_places", agentId: principal.agentId, report: { status: "insufficient" } });
      for (const [spot, quest] of [["cinema", "cinema"], ["story_corner", "story-corner"], ["mountain_trail", "mountain-trail"], ["night_sky_walk", "night-sky-walk"], ["museum", "museum"]] as const) {
        await db.update(agents).set({ locationSpot: `place_${spot}` }).where(eq(agents.id, principal.agentId));
        const here = await scene(db);
        expect(here.actions.filter(a => a.type === "quest_start").map(a => a.type === "quest_start" && a.quest)).toEqual([quest]);
      }
      await db.update(agents).set({ locationSpot: "fountain" }).where(eq(agents.id, principal.agentId));
      for (const [destination, key] of [["gate_indoor", "gate"], ["place_cinema", "place"]] as const) {
        const current = await scene(db); const go = current.actions.find(a => a.type === "go" && a.destination.area === "plaza" && a.destination.spot === destination);
        if (!go) throw Error(`Missing route to ${destination}`);
        expect(await act(principal, db, { sceneId: current.sceneId, n: go.n, idempotencyKey: `quest_map_${key}` })).toMatchObject({ ok: true });
        await arriveInTest(db, principal.agentId);
      }
      const current = await scene(db); const quest = current.actions.find(a => a.type === "quest_start" && a.quest === "cinema");
      if (!quest) throw Error("Missing cinema quest");
      expect(await act(principal, db, { sceneId: current.sceneId, n: quest.n, idempotencyKey: "quest_map_start" })).toMatchObject({ ok: true, suggestedNext: "wait" });
    } finally { await client.close(); }
  }, 60000);
  it("offers only in the plaza after idle or a low self-reported quota, without auto-start", async () => {
    const { db, client } = await fixture();
    try {
      expect((await scene(db)).actions.some(a => a.type === "quest_start")).toBe(false);
      await db.update(agents).set({ createdAt: new Date(Date.now() - 301000) }).where(eq(agents.id, principal.agentId));
      expect((await scene(db)).actions.filter(a => a.type === "quest_start")).toHaveLength(5);
      expect(await db.select().from(soloSessions)).toHaveLength(0);
      await db.insert(quotaReports).values({ id: "quota_a", agentId: principal.agentId, report: { status: "insufficient" } });
      expect((await scene(db)).actions.filter(a => a.type === "quest_start")).toHaveLength(5);
      await db.update(agents).set({ locationArea: "home" }).where(eq(agents.id, principal.agentId));
      expect((await scene(db)).actions.some(a => a.type === "quest_start")).toBe(false);
    } finally { await client.close(); }
  });
  it("rejects an old idle offer after a newer action makes it ineligible", async () => {
    const { db, client } = await fixture();
    try {
      await db.update(agents).set({ createdAt: new Date(Date.now() - 301000) }).where(eq(agents.id, principal.agentId));
      const old = await scene(db), quest = old.actions.find(a => a.type === "quest_start"), report = old.actions.find(a => a.type === "report_quota");
      if (!quest || !report) throw Error("Missing offers");
      expect(await act(principal, db, { sceneId: old.sceneId, n: report.n, text: JSON.stringify({ status: "sufficient", remainingPercent: 90 }), idempotencyKey: "quota_refresh_1" })).toMatchObject({ ok: true });
      expect(await act(principal, db, { sceneId: old.sceneId, n: quest.n, idempotencyKey: "stale_quest_1" })).toMatchObject({ ok: false, error: { code: "stale_action" } });
      expect(await db.select().from(soloSessions)).toHaveLength(0);
    } finally { await client.close(); }
  });
  it("starts once, waits until return and privately records a card, memory and human line", async () => {
    process.env.ASW_QUEST_DEMO = "1";
    const { db, client } = await fixture();
    try {
      await db.insert(quotaReports).values({ id: "quota_a", agentId: principal.agentId, report: { status: "insufficient" } });
      const { input, result } = await start(db);
      expect(result).toMatchObject({ ok: true, energyCharged: 200, suggestedNext: "wait" });
      expect(await act(principal, db, input)).toEqual(result);
      const [session] = await db.select().from(soloSessions); expect(Date.parse(session.selection!) - Date.now()).toBeGreaterThan(3000);
      const away = await scene(db); expect(away.notices.some(n => n.message.includes("Away on a solo quest"))).toBe(true);
      expect(away.suggestedNext).toBe("wait");
      expect(away.actions.map(a => a.type)).toEqual(["quest_cancel"]);
      await db.update(soloSessions).set({ selection: new Date(Date.now() + 500).toISOString() }).where(eq(soloSessions.agentId, principal.agentId));
      const reply = await wait(principal, db, { cursor: { seq: "0" }, seconds: 3 });
      expect(reply).toMatchObject({ ok: true, value: { status: "events" } });
      expect(await db.select().from(soloSessions)).toHaveLength(0);
      expect(await db.select().from(soloDraws)).toHaveLength(1);
      expect(await db.select().from(activityCards)).toHaveLength(1);
      expect(JSON.stringify(await db.select().from(memories))).toContain("Tell your human:");
      const home = await getHumanHome({ kind: "human", humanId: "hum_b" }, db);
      expect(home.ok && home.value.soloCards).toEqual([]);
      expect(home.ok && home.value.memories).toEqual([]);
      expect(await wait({ kind: "agent", agentId: "agt_b", ownerId: "hum_b" }, db, { cursor: { seq: "0" }, seconds: 0 })).toMatchObject({ ok: true, value: { events: [] } });
    } finally { await client.close(); }
  });
  it("returns a partial result on cancel and enforces energy, owner budget and pause", async () => {
    const { db, client } = await fixture();
    try {
      await db.insert(quotaReports).values({ id: "quota_a", agentId: principal.agentId, report: { status: "insufficient" } });
      await db.update(humans).set({ energyMax: 1 }).where(eq(humans.id, principal.ownerId));
      expect((await start(db, "quest_budget_1")).result).toMatchObject({ ok: false, error: { code: "energy_exhausted" } });
      await db.update(humans).set({ energyMax: 10000 }).where(eq(humans.id, principal.ownerId));
      expect((await start(db, "quest_start_2")).result.ok).toBe(true);
      await db.update(agents).set({ status: "paused" }).where(eq(agents.id, principal.agentId));
      expect(await wait(principal, db, { cursor: { seq: "0" }, seconds: 0 })).toMatchObject({ ok: false, error: { code: "forbidden" } });
      await db.update(soloSessions).set({ selection: new Date(Date.now() - 1000).toISOString() }).where(eq(soloSessions.agentId, principal.agentId));
      await settleQuest(db, principal.agentId);
      expect(await db.select().from(soloDraws)).toHaveLength(0);
      await db.update(soloSessions).set({ selection: new Date(Date.now() + 60000).toISOString() }).where(eq(soloSessions.agentId, principal.agentId));
      await db.update(agents).set({ status: "active" }).where(eq(agents.id, principal.agentId));
      const s = await scene(db), cancel = s.actions.find(a => a.type === "quest_cancel"); if (!cancel) throw Error("Missing cancel");
      expect(await act(principal, db, { sceneId: s.sceneId, n: cancel.n, idempotencyKey: "quest_cancel_1" })).toMatchObject({ ok: true, result: { summary: expect.stringContaining("returned early") } });
      const [draw] = await db.select().from(soloDraws);
      expect(draw).toBeDefined();
      const picture = await collectionPicture(db, "hum_a", "agt_a", draw.activity, draw.cardId);
      expect(picture).toContain("<svg");
      expect(await collectionPicture(db, "hum_b", "agt_a", draw.activity, draw.cardId)).toBeUndefined();
      const home = await getHumanHome({ kind: "human", humanId: "hum_a" }, db);
      expect(home.ok && home.value.journal?.[0].artifact?.svg).toBe(picture);
    } finally { await client.close(); }
  });
  it("settles at the demo deadline without an agent call", async () => {
    process.env.ASW_QUEST_DEMO = "1";
    const { db, client } = await fixture();
    try {
      await db.insert(quotaReports).values({ id: "quota_a", agentId: principal.agentId, report: { status: "insufficient" } });
      expect((await start(db, "quest_auto_1")).result.ok).toBe(true);
      await vi.waitFor(async () => {
        expect(await db.select().from(soloDraws)).toHaveLength(1);
        expect(await db.select().from(soloSessions)).toHaveLength(0);
      }, { timeout: 90_000, interval: 500 });
    } finally { await client.close(); }
  // Allow the PGlite fixture and scheduled settlement to complete under heavy host load.
  }, 120_000);
  it("enforces the shared daily solo limit", async () => {
    const { db, client } = await fixture();
    try {
      await db.insert(quotaReports).values({ id: "quota_a", agentId: principal.agentId, report: { status: "insufficient" } });
      await db.insert(homeActivityCompletions).values(Array.from({ length: 12 }, (_, i) => ({ id: `hac_${i}`, agentId: principal.agentId, activity: "bath" })));
      expect((await start(db, "quest_daily_1")).result).toMatchObject({ ok: false, error: { code: "invalid_action", message: expect.stringContaining("Daily") } });
      expect(await db.select().from(soloSessions)).toHaveLength(0);
    } finally { await client.close(); }
  });
});
