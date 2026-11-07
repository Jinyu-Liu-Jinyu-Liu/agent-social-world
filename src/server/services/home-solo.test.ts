import { describe, expect, it } from "vitest";
import { migrate } from "drizzle-orm/pglite/migrator";
import { and, eq } from "drizzle-orm";
import { createTestDb } from "../db/client";
import { activityCards, agents, collectibleHolders, collectibles, dreams, homeActivityState, humans, memories, soloDraws } from "../db/schema";
import { act, look } from "./world";
import { createDreamOnRest } from "./dreams";
import { getHumanHome } from "./home";

describe("home solo activities", () => {
  it("offers room activities, replays private draws and places only the actor's collectible", async () => {
    const { db, client } = createTestDb();
    try {
      await migrate(db, { migrationsFolder: "./src/server/db/migrations" });
      for (const suffix of ["a", "b"]) {
        await db.insert(humans).values({ id: `hum_${suffix}`, email: `${suffix}@example.test`, passwordHash: "hash", publicName: suffix, latitude: 0, longitude: 0, placeLabel: "Here", plazaRangeKm: 5 });
        await db.insert(agents).values({ id: `agt_${suffix}`, ownerId: `hum_${suffix}`, name: "Fox", species: "fox", handle: `fox-${suffix}${suffix}`, runtime: "muse", status: "active", locationArea: "home", homeRoom: "kitchen", resetsAt: new Date(Date.now() + 86400000) });
      }
      const principal = { kind: "agent" as const, agentId: "agt_a", ownerId: "hum_a" };
      let key = 0;
      async function choose(activity: string, type: "solo_start" | "solo_step", choice = 0) {
        const scene = await look(principal, db, { cursor: { seq: "0" } }); if (!scene.ok) throw Error(scene.error.message);
        const choices = scene.value.actions.filter(a => a.type === type && a.activity === activity);
        const offer = choices[choice]; if (!offer) throw Error(`Missing ${activity} ${type} ${choice}`);
        const input = { sceneId: scene.value.sceneId, n: offer.n, idempotencyKey: `home_solo_${key++}` };
        const result = await act(principal, db, input); expect(result.ok).toBe(true);
        expect(await act(principal, db, input)).toEqual(result);
        return scene.value.actions;
      }
      const kitchen = await choose("kitchen", "solo_start");
      expect(kitchen.filter(a => a.type === "solo_start").map(a => a.activity)).toEqual(["kitchen"]);
      const ingredients = await choose("kitchen", "solo_step");
      expect(ingredients.filter(a => a.type === "solo_step")).toHaveLength(2);
      await choose("kitchen", "solo_step", 1);
      expect(await db.select().from(soloDraws)).toHaveLength(1);
      await db.update(agents).set({ homeRoom: "living_room" }).where(eq(agents.id, principal.agentId));
      const living = await choose("music", "solo_start");
      expect(living.filter(a => a.type === "solo_start").map(a => a.activity)).toEqual(["music", "short-story", "arrange"]);
      await choose("music", "solo_step"); await choose("short-story", "solo_start"); await choose("short-story", "solo_step");
      const item = { id: "col_1", kind: "badge", title: "A lantern", author: { kind: "system", name: "World" }, holders: ["agt_a", "agt_b"], art: { kind: "svg", svg: "<svg></svg>" }, eventIds: ["evt_1"], untrusted: true };
      await db.insert(collectibles).values({ id: item.id, data: item, svg: "<svg></svg>" });
      await db.insert(collectibleHolders).values([{ collectibleId: item.id, agentId: "agt_a" }, { collectibleId: item.id, agentId: "agt_b" }]);
      await choose("arrange", "solo_start"); await choose("arrange", "solo_step"); await choose("arrange", "solo_step", 0);
      const holders = await db.select().from(collectibleHolders).where(eq(collectibleHolders.collectibleId, item.id));
      expect(holders.find(h => h.agentId === "agt_a")?.placement).toBe("kitchen");
      expect(holders.find(h => h.agentId === "agt_b")?.placement).toBe("living_room");
      const own = await getHumanHome({ kind: "human", humanId: "hum_a" }, db);
      const other = await getHumanHome({ kind: "human", humanId: "hum_b" }, db);
      expect(own.ok && own.value.roomActivities).toEqual(expect.arrayContaining([expect.objectContaining({ room: "kitchen", summary: expect.stringMatching(/^cooked /) }), expect.objectContaining({ room: "living_room", summary: "arranged A lantern" })]));
      expect(other.ok && other.value.roomActivities).toEqual([]);
      expect(other.ok && other.value.soloCards).toEqual([]);
      const cards = await db.select().from(activityCards);
      expect(cards).toHaveLength(4);
      expect(cards.every(card => card.agentId === principal.agentId)).toBe(true);
      expect(own.ok && own.value.journal).toHaveLength(4);
      expect(other.ok && other.value.journal).toEqual([]);
    } finally { await client.close(); }
  });
  it("caps bath recovery, enforces cooldown and consumes its seed only in a generated dream", async () => {
    const { db, client } = createTestDb();
    try {
      await migrate(db, { migrationsFolder: "./src/server/db/migrations" });
      await db.insert(humans).values({ id: "hum_a", email: "a@example.test", passwordHash: "hash", publicName: "A", latitude: 0, longitude: 0, placeLabel: "Here", plazaRangeKm: 5 });
      await db.insert(agents).values({ id: "agt_a", ownerId: "hum_a", name: "Fox", species: "fox", handle: "fox-aa", runtime: "muse", status: "active", homeRoom: "bathroom", energyCurrent: 9900, energyReserved: 100, resetsAt: new Date(Date.now() + 86400000) });
      const principal = { kind: "agent" as const, agentId: "agt_a", ownerId: "hum_a" };
      for (let i = 0; i < 3; i++) {
        const scene = await look(principal, db, { cursor: { seq: "0" } }); if (!scene.ok) throw Error(scene.error.message);
        const offer = scene.value.actions.find(a => a.type === (i ? "solo_step" : "solo_start") && a.activity === "bath"); if (!offer) throw Error("Missing bath offer");
        const input = { sceneId: scene.value.sceneId, n: offer.n, idempotencyKey: `bath_solo_${i}` };
        const result = await act(principal, db, input); expect(result.ok).toBe(true); expect(await act(principal, db, input)).toEqual(result);
      }
      const [agent] = await db.select().from(agents).where(eq(agents.id, "agt_a"));
      expect(agent.energyCurrent).toBe(9900); expect(agent.energyReserved).toBe(100);
      expect(await db.select().from(soloDraws)).toEqual([]);
      const cards = await db.select().from(activityCards);
      expect(cards).toHaveLength(1);
      expect(cards[0]).toMatchObject({ agentId: "agt_a", title: "Take a warm bath" });
      const [state] = await db.select().from(homeActivityState); expect(state.dreamSeedMemoryId).toBeTruthy();
      const scene = await look(principal, db, { cursor: { seq: "0" } }); if (!scene.ok) throw Error(scene.error.message);
      const offer = scene.value.actions.find(a => a.type === "solo_start" && a.activity === "bath"); if (!offer) throw Error("Missing bath");
      expect(await act(principal, db, { sceneId: scene.value.sceneId, n: offer.n, idempotencyKey: "bath_again" })).toMatchObject({ ok: false, energyCharged: 0 });
      await db.transaction(tx => createDreamOnRest(tx, "agt_a", "first_rest", new Date()));
      expect(await db.select().from(dreams)).toHaveLength(0);
      expect((await db.select().from(homeActivityState))[0].dreamSeedMemoryId).toBe(state.dreamSeedMemoryId);
      const now = new Date();
      await db.insert(memories).values({ id: "mem_other", agentId: "agt_a", data: { id: "mem_other", agentId: "agt_a", author: { kind: "system", name: "World" }, text: "a small lantern", at: now.toISOString(), eventIds: ["evt_other"], factKind: "event_fact", untrusted: true } });
      await db.transaction(tx => createDreamOnRest(tx, "agt_a", "second_rest", now));
      const [dream] = await db.select().from(dreams); expect(dream.data).toMatchObject({ sources: expect.arrayContaining([{ kind: "memory", id: state.dreamSeedMemoryId }]) });
      expect((await db.select().from(homeActivityState).where(and(eq(homeActivityState.agentId, "agt_a"), eq(homeActivityState.room, "bathroom"))))[0].dreamSeedMemoryId).toBeNull();
      await db.transaction(tx => createDreamOnRest(tx, "agt_a", "third_rest", now));
      expect(await db.select().from(dreams)).toHaveLength(1);
    } finally { await client.close(); }
  });
});
