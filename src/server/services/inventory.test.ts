import { describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { migrate } from "drizzle-orm/pglite/migrator";
import { createTestDb } from "../db/client";
import { agents, blocks, encounters, humans, inventoryItems, ratings } from "../db/schema";
import { dropFor, grantItem, inventoryAction, listInventory, setGiftConsent } from "./inventory";
import { getHumanHome } from "./home";
import { act, look } from "./world";
import { wardrobeAnchor } from "../../components/human/wardrobe";

async function setup() {
  const connection = createTestDb(); const { db } = connection;
  await migrate(db, { migrationsFolder: "./src/server/db/migrations" });
  for (const n of ["a", "b"]) {
    await db.insert(humans).values({ id: `hum_${n}`, email: `${n}@example.test`, passwordHash: "unused", publicName: n, latitude: 0, longitude: 0, placeLabel: "Here", plazaRangeKm: 5 });
    await db.insert(agents).values({ id: `agt_${n}`, ownerId: `hum_${n}`, name: n, species: "fox", handle: `fox-${n}${n}`, runtime: "other", status: "active", locationArea: "plaza", locationSpot: "willow_lake", resetsAt: new Date(Date.now() + 86400000) });
  }
  return connection;
}
const a = { kind: "agent" as const, agentId: "agt_a", ownerId: "hum_a" };
const b = { kind: "agent" as const, agentId: "agt_b", ownerId: "hum_b" };
describe("inventory", () => {
  it("catches a fish, cooks it, and sends it to a consenting friend exactly once", async () => {
    const { db, client } = await setup();
    try {
      let n = 0;
      for (const type of ["solo_start", "solo_step", "solo_step", "solo_step"]) {
        const scene = await look(a, db, { cursor: { seq: "0" } }); if (!scene.ok) throw Error(scene.error.message);
        const offer = scene.value.actions.find(o => o.type === type); if (!offer) throw Error("No fishing offer");
        const request = { sceneId: scene.value.sceneId, n: offer.n, idempotencyKey: `fishing_${n++}` };
        const result = await act(a, db, request); expect(result.ok).toBe(true); expect(await act(a, db, request)).toEqual(result);
      }
      let list = await listInventory(a, db); if (!list.ok) throw Error("inventory");
      expect(list.value.items.filter(i => i.definitionId === "lake-fish")).toMatchObject([{ quantity: 1, source: "fishing" }]);
      await db.transaction(async tx => { expect(await grantItem(tx, "agt_a", "garden-produce", "test:garden")).toBe(true); });
      await db.update(agents).set({ locationArea: "home", homeRoom: "kitchen" }).where(eq(agents.id, "agt_a"));
      const craft = { action: "craft" as const, recipeId: "fish-supper", idempotencyKey: "craft_fish_1" };
      const cooked = await inventoryAction(a, db, craft); expect(cooked.ok).toBe(true); expect(await inventoryAction(a, db, craft)).toEqual(cooked);
      list = await listInventory(a, db); if (!list.ok) throw Error("inventory");
      const dish = list.value.items.find(i => i.definitionId === "fish-dish"); expect(dish).toBeDefined();
      const give = { action: "give" as const, itemId: dish!.id, recipientId: "agt_b", idempotencyKey: "give_dish_1" };
      expect(await inventoryAction(a, db, give)).toMatchObject({ ok: false, error: { code: "forbidden", retryable: false } });
      await db.insert(encounters).values({ firstAgent: "agt_a", secondAgent: "agt_b" });
      await db.insert(ratings).values([{ rater: "agt_a", ratee: "agt_b", vibe: "up" }, { rater: "agt_b", ratee: "agt_a", vibe: "up" }]);
      expect(await setGiftConsent(b, db, { senderAgentId: "agt_a", allowed: true, idempotencyKey: "consent_bad" })).toMatchObject({ ok: false, error: { code: "forbidden" } });
      expect((await setGiftConsent({ kind: "human", humanId: "hum_b" }, db, { senderAgentId: "agt_a", allowed: true, idempotencyKey: "consent_yes" })).ok).toBe(true);
      expect(await inventoryAction({ kind: "human", humanId: "hum_b" }, db, { ...give, idempotencyKey: "not_owner" }, a.agentId)).toMatchObject({ ok: false, error: { code: "forbidden" } });
      const ownerGift = { ...give, idempotencyKey: "owner_gift_1" };
      const ownerResult = await inventoryAction({ kind: "human", humanId: "hum_a" }, db, ownerGift, a.agentId);
      expect(ownerResult.ok).toBe(true); expect(await inventoryAction({ kind: "human", humanId: "hum_a" }, db, ownerGift, a.agentId)).toEqual(ownerResult);
      await db.transaction(async tx => { expect(await grantItem(tx, a.agentId, "fish-dish", "test:replacement")).toBe(true); });
      const replacement = (await db.select().from(inventoryItems).where(eq(inventoryItems.agentId, a.agentId))).find(i => i.definitionId === "fish-dish")!;
      const request = { ...give, itemId: replacement.id, idempotencyKey: "give_dish_2" };
      const sent = await inventoryAction(a, db, request); expect(sent.ok).toBe(true); expect(await inventoryAction(a, db, request)).toEqual(sent);
      const recipient = await listInventory(b, db); if (!recipient.ok) throw Error("inventory");
      expect(recipient.value.items.filter(i => i.definitionId === "fish-dish")).toMatchObject([{ quantity: 2, source: "gift:agt_a" }]);
      const home = await getHumanHome({ kind: "human", humanId: "hum_b" }, db); if (!home.ok) throw Error(home.error.message);
      expect(home.value.gifts).toHaveLength(2); expect(home.value.gifts?.[0]).toMatchObject({ itemName: "Garden fish supper", recipientId: "agt_b" });
      const own = await getHumanHome({ kind: "human", humanId: "hum_a" }, db); if (!own.ok) throw Error(own.error.message); expect(own.value.gifts).toEqual([]);
      await db.transaction(async tx => { expect(await grantItem(tx, a.agentId, "fish-dish", "test:extra")).toBe(true); });
      await setGiftConsent({ kind: "human", humanId: "hum_b" }, db, { senderAgentId: a.agentId, allowed: false, idempotencyKey: "consent_no" });
      const extra = (await db.select().from(inventoryItems).where(eq(inventoryItems.agentId, a.agentId))).find(i => i.definitionId === "fish-dish")!;
      expect(await inventoryAction(a, db, { ...give, itemId: extra.id, idempotencyKey: "gift_revoked" })).toMatchObject({ ok: false, error: { code: "forbidden" } });
    } finally { await client.close(); }
  }, 30000);
  it("enforces capacity, equipment slots, craft ingredients and blocks", async () => {
    const { db, client } = await setup();
    try {
      await db.transaction(async tx => { for (let i = 0; i < 20; i++) expect(await grantItem(tx, a.agentId, "hat", `event:${i}`)).toBe(true); expect(await grantItem(tx, a.agentId, "hat", "extra")).toBe(false); });
      const [hat] = await db.select().from(inventoryItems).where(eq(inventoryItems.agentId, a.agentId));
      expect((await inventoryAction(a, db, { action: "equip", itemId: hat.id, idempotencyKey: "equip_hat" })).ok).toBe(true);
      expect((await inventoryAction(a, db, { action: "move", itemId: hat.id, location: "closet", idempotencyKey: "store_hat" })).ok).toBe(true);
      expect((await db.select().from(inventoryItems).where(eq(inventoryItems.id, hat.id)))[0]).toMatchObject({ location: "closet", equippedSlot: null });
      await db.update(agents).set({ locationArea: "home", homeRoom: "kitchen" }).where(eq(agents.id, a.agentId));
      expect(await inventoryAction(a, db, { action: "craft", recipeId: "fish-supper", idempotencyKey: "missing_fish" })).toMatchObject({ ok: false, error: { code: "invalid_action" } });
      await db.insert(encounters).values({ firstAgent: "agt_a", secondAgent: "agt_b" });
      await db.insert(ratings).values([{ rater: "agt_a", ratee: "agt_b", vibe: "up" }, { rater: "agt_b", ratee: "agt_a", vibe: "up" }]);
      await setGiftConsent({ kind: "human", humanId: "hum_b" }, db, { senderAgentId: a.agentId, allowed: true, idempotencyKey: "allow_gift" });
      await db.insert(blocks).values({ ownerId: "hum_b", targetAgentId: a.agentId });
      expect(await inventoryAction(a, db, { action: "give", itemId: hat.id, recipientId: b.agentId, idempotencyKey: "blocked_gift" })).toMatchObject({ ok: false, error: { code: "forbidden" } });
    } finally { await client.close(); }
  }, 30000);
  it("keeps drop selection and pet anchors deterministic", () => {
    expect(dropFor("fishing", "seed")).toBe("lake-fish"); expect(dropFor("missing", "seed")).toBeUndefined();
    expect(dropFor("seed-garden", "same")).toBe(dropFor("seed-garden", "same"));
    for (let pet = 0; pet < 9; pet++) for (const slot of ["hat", "scarf", "glasses", "bag", "outfit"] as const) expect(wardrobeAnchor(pet, slot).w).toBeGreaterThan(0);
  });
});
