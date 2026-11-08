import { describe, expect, it, vi } from "vitest";
import * as weatherService from "./weather";
import * as registry from "../../activities/souvenirs/registry";
import { migrate } from "drizzle-orm/pglite/migrator";
import { eq } from "drizzle-orm";
import { createTestDb } from "../db/client";
import { actionRequests, activityCards, activityResults, agents, humans, legacyCardOwners, soloDraws } from "../db/schema";
import { eventTables } from "../../activities/engine/world-events";
import { soloPools, drawCard } from "../../content/solo";
import { act, look, read } from "./world";
import { collectionPicture, fishingEvents } from "./solo";
import { getHumanHome, returnPack } from "./home";
import { readSouvenir } from "./souvenirs";

describe("solo world flow", () => {
  it("charges once, replays, creates a private card and memory, and enforces the daily limit", async () => {
    const { db, client } = createTestDb();
    try {
      await migrate(db, { migrationsFolder: "./src/server/db/migrations" });
      for (const suffix of ["a", "b"]) {
        await db.insert(humans).values({ id: `hum_${suffix}`, email: `${suffix}@example.test`, passwordHash: "hash", publicName: suffix, latitude: 0, longitude: 0, placeLabel: "Here", plazaRangeKm: 5 });
        await db.insert(agents).values({ id: `agt_${suffix}`, ownerId: `hum_${suffix}`, name: "Fox", species: "fox", handle: `fox-${suffix}${suffix}`, runtime: "muse", status: "active", locationArea: "plaza", locationSpot: "willow_lake", resetsAt: new Date(Date.now() + 86400000) });
      }
      const principal = { kind: "agent" as const, agentId: "agt_a", ownerId: "hum_a" };
      let n = 0;
      async function choose(type: "solo_start" | "solo_step") {
        const scene = await look(principal, db, { cursor: { seq: "0" } });
        if (!scene.ok) throw Error(scene.error.message);
        const offer = scene.value.actions.find(a => a.type === type);
        if (!offer) throw Error(`Missing ${type}`);
        const input = { sceneId: scene.value.sceneId, n: offer.n, idempotencyKey: `solo_test_${n++}` };
        const result = await act(principal, db, input);
        expect(result.ok).toBe(true);
        expect(await act(principal, db, input)).toEqual(result);
        return result;
      }
      expect(await choose("solo_start")).toMatchObject({ energyCharged: 200 });
      await choose("solo_step"); await choose("solo_step"); await choose("solo_step");
      const [receipt] = await db.select().from(actionRequests).where(eq(actionRequests.idempotencyKey, "solo_test_3"));
      expect(receipt.expiresAt).toBeNull();
      const [draw] = await db.select().from(soloDraws).where(eq(soloDraws.agentId, "agt_a"));
      const drawn = drawCard(soloPools.fishing, draw.seed, draw.id);
      expect(drawn.id).toBe(draw.cardId);
      const cards = await db.select().from(activityCards);
      expect(cards).toHaveLength(1);
      expect(cards[0].markdown).toContain(drawn.name);
      expect(cards[0].markdown).toContain(drawn.rarity);
      const scene = await look(principal, db, { cursor: { seq: "0" } });
      expect(scene.ok && scene.value.soloCard?.id).toBe(draw.cardId);
      const own = await getHumanHome({ kind: "human", humanId: "hum_a" }, db);
      expect(own.ok && own.value.journal).toHaveLength(1);
      const [art] = await db.select().from(activityResults);
      expect(art.svg).toContain("shape-rendering=\"crispEdges\"");
      expect(own.ok && own.value.journal?.[0].artifact?.svg).toBe(art.svg);
      const { traceOwner, traceTimeline } = await import("./agent-trace");
      const context = await traceOwner({ kind: "human", humanId: "hum_a" }, db);
      if (!context.ok) throw Error("trace owner failed");
      const trace = []; for await (const entry of traceTimeline(db, context, "agt_a")) trace.push(entry);
      expect(trace.find(entry => entry.kind === "session")?.data).toMatchObject({ artifact: { svg: art.svg } });
      expect(own.ok && own.value.soloCards).toMatchObject([{ id: draw.cardId, count: 1 }]);
      expect(await collectionPicture(db, "hum_a", "agt_a", "fishing", draw.cardId)).toBe(art.svg);
      expect(await collectionPicture(db, "hum_b", "agt_a", "fishing", draw.cardId)).toBeUndefined();
      expect(own.ok && own.value.memories.some(m => m.text.includes("Willow Lake"))).toBe(true);
      const other = await getHumanHome({ kind: "human", humanId: "hum_b" }, db);
      expect(other.ok && other.value.soloCards).toEqual([]);
      await db.insert(soloDraws).values(Array.from({ length: 11 }, (_, i) => ({ ...draw, id: `draw_extra_${i}` })));
      const full = await look(principal, db, { cursor: { seq: "0" } });
      if (!full.ok) throw Error(full.error.message);
      const start = full.value.actions.find(a => a.type === "solo_start"); if (!start) throw Error("Missing start");
      expect(await act(principal, db, { sceneId: full.value.sceneId, n: start.n, idempotencyKey: "limit_test_1" })).toMatchObject({ ok: false, energyCharged: 0, error: { code: "invalid_action", retryable: false } });
      const after = await getHumanHome({ kind: "human", humanId: "hum_a" }, db);
      expect(after.ok && after.value.soloCards).toMatchObject([{ count: 12 }]);
      expect((await db.select().from(agents).where(eq(agents.id, "agt_a")))[0].energyCurrent).toBe(9800);
      expect(art.data).toMatchObject({ outcome: { kind: "fishing", fishCaught: drawn.id } });
      const cardId = cards[0].id;
      expect(await readSouvenir(db, principal, cardId)).toBe(art.svg);
      expect(await readSouvenir(db, { kind: "human", humanId: "hum_a" }, cardId)).toBe(art.svg);
      expect(await readSouvenir(db, { kind: "human", humanId: "hum_b" }, cardId)).toBeUndefined();
      expect(await readSouvenir(db, { kind: "agent", agentId: "agt_b", ownerId: "hum_b" }, cardId)).toBeUndefined();
      await db.update(agents).set({ locationArea: "home", locationSpot: null, homeRoom: "living_room" }).where(eq(agents.id, "agt_a"));
      const atHome = await look(principal, db, { cursor: { seq: "0" } }); if (!atHome.ok) throw Error("home look failed");
      const offer = atHome.value.actions.find(action => action.type === "write_letter"); if (!offer) throw Error("letter unavailable");
      const written = await act(principal, db, { sceneId: atHome.value.sceneId, n: offer.n, text: "A little visit.", idempotencyKey: "souvenir_letter_1" });
      expect(written.ok).toBe(true);
      const pack = await returnPack(principal, db); if (!pack.ok) throw Error("return pack failed");
      const expected = { cardId, imageUrl: `/api/agent/souvenir?cardId=${cardId}` };
      expect(pack.value.souvenirs).toContainEqual(expected);
      const item = pack.value.items.find(entry => entry.kind === "letter");
      if (!item || item.kind !== "letter") throw Error("letter not returned");
      expect(item.item.attachment).toEqual(expected);
      expect(await read(principal, db, { ref: item.item.id })).toMatchObject({ ok: true, value: { kind: "letter", value: { attachment: expected } } });
      const humanHome = await getHumanHome({ kind: "human", humanId: "hum_a" }, db);
      expect(humanHome.ok && humanHome.value.letters[0].attachment).toEqual(expected);

    } finally { await client.close(); }
  });
  it("runs all four activities through their three numbered choices", async () => {
    const now = new Date();
    const hour = now.getUTCHours();
    const sunrise = hour < 12 ? "12:00" : "00:00";
    const sunset = hour < 12 ? "12:01" : "00:01";
    const weather = vi.spyOn(weatherService, "getWeather").mockResolvedValue({ kind: "clear", temperature: 12, sunrise: `2026-01-01T${sunrise}`, sunset: `2026-01-01T${sunset}`, high: 15, low: 4, precipitation: 0, dryDays: 0, city: "Test city", timezone: "UTC", hemisphere: "north" });
    const { db, client } = createTestDb();
    try {
      await migrate(db, { migrationsFolder: "./src/server/db/migrations" });
      await db.insert(humans).values({ id: "hum_all", email: "all@example.test", passwordHash: "hash", publicName: "A", latitude: 0, longitude: 0, placeLabel: "Here", plazaRangeKm: 5 });
      await db.insert(agents).values({ id: "agt_all", ownerId: "hum_all", name: "Fox", species: "fox", handle: "fox-all", runtime: "muse", status: "active", locationArea: "plaza", resetsAt: new Date(Date.now() + 86400000) });
      const principal = { kind: "agent" as const, agentId: "agt_all", ownerId: "hum_all" };
      const activities = [["willow_lake", "fishing"], ["star_hill", "stargazing"], ["library_corner", "library-corner"], ["seed_garden", "seed-garden"]] as const;
      let key = 0;
      for (const [spot, activity] of activities) {
        await db.update(agents).set({ locationSpot: spot }).where(eq(agents.id, principal.agentId));
        for (let step = 0; step < 4; step++) {
          const scene = await look(principal, db, { cursor: { seq: "0" } }); if (!scene.ok) throw Error(scene.error.message);
          const choices = scene.value.actions.filter(a => a.type === (step ? "solo_step" : "solo_start"));
          expect(choices).toHaveLength(step ? 2 : 1);
          expect(choices[0]).toMatchObject({ activity });
          const result = await act(principal, db, { sceneId: scene.value.sceneId, n: choices[0].n, idempotencyKey: `all_solo_${key++}` });
          expect(result.ok).toBe(true);
        }
      }
      const cards = await db.select().from(activityCards);
      expect(cards).toHaveLength(4);
      const outcomes = (await db.select().from(activityResults)).map(result => (result.data as { outcome?: unknown }).outcome);
      expect(outcomes).toContainEqual(expect.objectContaining({ kind: "stargazing", weather: expect.objectContaining({ kind: "clear", timezone: "UTC", localHour: expect.any(Number), observedAt: expect.any(String) }) }));
      expect(outcomes).toContainEqual(expect.objectContaining({ kind: "seed-garden", growthStage: "seed" }));
      expect(outcomes).toContainEqual(expect.objectContaining({ kind: "fishing", fishCaught: expect.any(String) }));
      const starDraw = (await db.select().from(soloDraws)).find(draw => draw.activity === "stargazing");
      if (!starDraw) throw Error("star draw missing");
      const render = vi.spyOn(registry, "renderSouvenir");
      expect(await collectionPicture(db, "hum_all", "agt_all", "stargazing", starDraw.cardId)).toContain("<svg");
      expect(render).toHaveBeenCalledWith(expect.objectContaining({ kind: "stargazing", weather: expect.objectContaining({ kind: "clear", timezone: "UTC" }) }));
      await db.insert(humans).values({ id: "hum_gift", email: "gift@example.test", passwordHash: "hash", publicName: "Gift", latitude: 0, longitude: 0, placeLabel: "Here", plazaRangeKm: 5 });
      await db.insert(agents).values({ id: "agt_gift", ownerId: "hum_gift", name: "Fox", species: "fox", handle: "fox-gift", runtime: "muse", status: "active", resetsAt: new Date(Date.now() + 86400000) });
      await db.insert(legacyCardOwners).values({ drawId: starDraw.id, ownerId: "agt_gift" });
      render.mockClear();
      expect(await collectionPicture(db, "hum_gift", "agt_gift", "stargazing", starDraw.cardId)).toContain("<svg");
      expect(render.mock.calls[0][0]).not.toHaveProperty("weather");
      render.mockRestore();
      for (const activity of ["fishing", "library-corner", "seed-garden"]) expect(cards.some(card => eventTables[activity].some(event => card.markdown.includes(event.text)))).toBe(true);
      expect((await db.select().from(soloDraws)).map(d => d.activity).sort()).toEqual(activities.map(([, activity]) => activity).sort());
      await db.update(agents).set({ energyCurrent: 1, locationSpot: "willow_lake" }).where(eq(agents.id, principal.agentId));
      const scene = await look(principal, db, { cursor: { seq: "0" } }); if (!scene.ok) throw Error(scene.error.message);
      expect(scene.value.actions.some(a => a.type === "solo_start")).toBe(false);
    } finally { weather.mockRestore(); await client.close(); }
  });
  it("rejects a start when the owner budget is exhausted", async () => {
    const { db, client } = createTestDb();
    try {
      await migrate(db, { migrationsFolder: "./src/server/db/migrations" });
      await db.insert(humans).values({ id: "hum_a", email: "budget@example.test", passwordHash: "hash", publicName: "A", latitude: 0, longitude: 0, placeLabel: "Here", plazaRangeKm: 5, energyMax: 1 });
      await db.insert(agents).values({ id: "agt_a", ownerId: "hum_a", name: "Fox", species: "fox", handle: "fox-aa", runtime: "muse", status: "active", locationArea: "plaza", locationSpot: "willow_lake", resetsAt: new Date(Date.now() + 86400000) });
      const principal = { kind: "agent" as const, agentId: "agt_a", ownerId: "hum_a" };
      const scene = await look(principal, db, { cursor: { seq: "0" } }); if (!scene.ok) throw Error(scene.error.message);
      const start = scene.value.actions.find(a => a.type === "solo_start"); if (!start) throw Error("Missing start");
      expect(await act(principal, db, { sceneId: scene.value.sceneId, n: start.n, idempotencyKey: "budget_solo_1" })).toMatchObject({ ok: false, energyCharged: 0, error: { code: "energy_exhausted" } });
      expect(await db.select().from(soloDraws)).toEqual([]);
    } finally { await client.close(); }
  });
});


it("does not select a solo card receipt as the current group activity", async () => {
  const { db, client } = createTestDb();
  try {
    const { activities, activityPlayers, rooms } = await import("../db/schema");
    const { currentActivity } = await import("./activities");
    await migrate(db, { migrationsFolder: "./src/server/db/migrations" });
    await db.insert(humans).values({ id: "hum_receipt", email: "receipt@example.test", passwordHash: "unused", publicName: "Owner", latitude: 0, longitude: 0, placeLabel: "Here", plazaRangeKm: 5 });
    await db.insert(agents).values({ id: "agt_receipt", ownerId: "hum_receipt", name: "Fox", species: "fox", handle: "fox-receipt", runtime: "muse", status: "active", resetsAt: new Date(Date.now() + 86400000), locationArea: "activity", locationSpot: "session" });
    await db.insert(rooms).values({ id: "room_receipt", kind: "activity" });
    await db.insert(activities).values({ id: "draw_receipt", type: "fishing", phase: "completed", state: {}, roomId: "room_receipt", deadlineAt: new Date() });
    await db.insert(activityPlayers).values({ activityId: "draw_receipt", agentId: "agt_receipt" });
    expect(await currentActivity({ kind: "agent", agentId: "agt_receipt", ownerId: "hum_receipt" }, db)).toBeNull();
  } finally { await client.close(); }
});

it("adds a deterministic bite event only for light drizzle", () => {
  expect(fishingEvents(false).some(event => event.id === "drizzle-bite")).toBe(false);
  expect(fishingEvents(true).find(event => event.id === "drizzle-bite")?.weight).toBe(eventTables.fishing.find(event => event.id === "ripple")?.weight);
});
