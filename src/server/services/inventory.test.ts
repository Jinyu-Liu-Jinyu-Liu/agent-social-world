import { describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { migrate } from "drizzle-orm/pglite/migrator";
import { createTestDb } from "../db/client";
import { agents, blocks, encounters, humans, inventoryItems, ratings } from "../db/schema";
import { dropFor, grantItem, inventoryAction, listInventory, listOwnedWardrobe, setGiftConsent } from "./inventory";
import { getHumanHome } from "./home";
import { act, look } from "./world";
import { wardrobeOffset, orderedWardrobeLayers } from "../../components/human/wardrobe";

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
  it("transfers a household gift once without minting coins or badges", async () => {
    const { db, client } = await setup();
    try {
      const { coinLedger, dailyRewards, gifts } = await import("../db/schema");
      await db.update(agents).set({ ownerId: "hum_a" }).where(eq(agents.id, "agt_b"));
      await db.transaction(tx => grantItem(tx, a.agentId, "fish-dish", "test:household"));
      const inventory = await listInventory(a, db); if (!inventory.ok) throw Error("inventory");
      const item = inventory.value.items.find(row => row.definitionId === "fish-dish"); if (!item) throw Error("item");
      const request = { action: "give" as const, itemId: item.id, recipientId: "agt_b", idempotencyKey: "household_gift" };
      const result = await inventoryAction(a, db, request);
      expect(result.ok).toBe(true);
      expect(await inventoryAction(a, db, request)).toEqual(result);
      expect(await db.select().from(gifts)).toHaveLength(1);
      expect(await db.select().from(coinLedger)).toHaveLength(0);
      expect(await db.select().from(dailyRewards)).toHaveLength(0);
      const recipient = await listInventory({ ...b, ownerId: "hum_a" }, db); if (!recipient.ok) throw Error("recipient inventory");
      expect(recipient.value.items.some(row => row.definitionId === "fish-dish")).toBe(true);
    } finally { await client.close(); }
  });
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
      const { choreographyEvents } = await import("../db/schema");
      const cues = (await db.select().from(choreographyEvents).where(eq(choreographyEvents.viewerId, "hum_a"))).map(row => row.cue as { action?: string });
      expect(cues.filter(cue => cue.action === "craft")).toHaveLength(1);
      expect(cues.filter(cue => cue.action === "gift")).toHaveLength(2);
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
      expect((await inventoryAction(a, db, { action: "equip", itemId: hat.id, idempotencyKey: "equip_elsewhere" })).ok).toBe(false);
      await db.update(agents).set({ locationSpot: "place_dressing_room" }).where(eq(agents.id, a.agentId));
      expect((await inventoryAction(a, db, { action: "equip", itemId: hat.id, idempotencyKey: "equip_hat" })).ok).toBe(true);
      expect((await inventoryAction(a, db, { action: "move", itemId: hat.id, location: "closet", idempotencyKey: "store_hat" })).ok).toBe(true);
      expect((await db.select().from(inventoryItems).where(eq(inventoryItems.id, hat.id)))[0]).toMatchObject({ location: "closet", equippedSlot: null });
      const { choreographyEvents } = await import("../db/schema");
      const cues = (await db.select().from(choreographyEvents).where(eq(choreographyEvents.viewerId, "hum_a"))).map(row => row.cue as { action?: string });
      expect(cues.map(cue => cue.action)).toEqual(["equip", "inventory_move"]);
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
    for (let pet = 0; pet < 9; pet++) expect(wardrobeOffset(pet)).toHaveProperty("y");
    expect(orderedWardrobeLayers([{ slot: "hat", definitionId: "hat" }, { slot: "bag", definitionId: "bag" }]).map(item => item.slot)).toEqual(["bag", "hat"]);
  });
});

it("projects historical cards and collectibles, moves them, and transfers ownership without rewriting the draw receipt", async () => {
  const { db, client } = await setup();
  try {
    const { soloPools } = await import("../../content/solo");
    const { collectibles, collectibleHolders, legacyCardOwners, soloDraws } = await import("../db/schema");
    const { soloCollection } = await import("./solo");
    const { getDecorations } = await import("./decorations");
    const pool = soloPools.fishing, card = pool.cards[0];
    await db.insert(soloDraws).values({ id: "draw_legacy", agentId: a.agentId, activity: pool.activity, cardId: card.id, seed: "abcd", pool });
    const artifact = { id: "col_legacy", kind: "badge", title: "Old lantern", author: { kind: "system", name: "World" }, holders: [a.agentId], art: { kind: "svg", svg: "<svg></svg>" }, eventIds: ["evt_legacy"], untrusted: true };
    await db.insert(collectibles).values({ id: artifact.id, data: artifact, svg: "<svg></svg>" });
    await db.insert(collectibleHolders).values({ collectibleId: artifact.id, agentId: a.agentId, placement: "living_room" });
    let list = await listInventory(a, db); if (!list.ok) throw Error("inventory");
    expect(list.value.items).toEqual(expect.arrayContaining([expect.objectContaining({ id: "legacy:card:draw_legacy", definition: expect.objectContaining({ category: "card", name: card.name }), sourceActivity: "fishing" }), expect.objectContaining({ id: "legacy:collectible:col_legacy", sourceActivity: "evt_legacy", definition: expect.objectContaining({ category: "collectible", name: "Old lantern" }) })]));
    expect((await inventoryAction(a, db, { action: "move", itemId: "legacy:collectible:col_legacy", location: "chest", idempotencyKey: "store_old" })).ok).toBe(true);
    const stored = await getDecorations({ kind: "human", humanId: "hum_a" }, db); expect(stored.ok && stored.value).toEqual([]);
    list = await listInventory(a, db); if (!list.ok) throw Error("inventory");
    const old = list.value.items.find(i => i.definitionId === "legacy-collectible")!;
    expect((await inventoryAction(a, db, { action: "move", itemId: old.id, location: "inventory", idempotencyKey: "take_old" })).ok).toBe(true);
    await db.insert(encounters).values({ firstAgent: a.agentId, secondAgent: b.agentId });
    await db.insert(ratings).values([{ rater: a.agentId, ratee: b.agentId, vibe: "up" }, { rater: b.agentId, ratee: a.agentId, vibe: "up" }]);
    await setGiftConsent({ kind: "human", humanId: "hum_b" }, db, { senderAgentId: a.agentId, allowed: true, idempotencyKey: "legacy_consent" });
    for (const [id, key] of [["legacy:card:draw_legacy", "gift_card"], [old.id, "gift_artifact"]]) {
      const request = { action: "give" as const, itemId: id, recipientId: b.agentId, idempotencyKey: key };
      const sent = await inventoryAction(a, db, request); expect(sent.ok).toBe(true); expect(await inventoryAction(a, db, request)).toEqual(sent);
    }
    const recipient = await listInventory(b, db); if (!recipient.ok) throw Error("inventory");
    expect(recipient.value.items.map(item => item.definition?.name)).toEqual(expect.arrayContaining([card.name, "Old lantern"]));
    const home = await getHumanHome({ kind: "human", humanId: b.ownerId }, db); if (!home.ok) throw Error(home.error.message); expect(home.value.gifts?.map(gift => gift.itemName)).toEqual(expect.arrayContaining([card.name, "Old lantern"]));
    const sender = await listInventory(a, db); if (!sender.ok) throw Error("inventory");
    expect(sender.value.items.filter(item => item.definitionId.startsWith("legacy-"))).toEqual([]);
    expect((await db.select().from(soloDraws).where(eq(soloDraws.id, "draw_legacy")))[0].agentId).toBe(a.agentId);
    expect(await soloCollection(db, [a.agentId])).toEqual([]); expect(await soloCollection(db, [b.agentId])).toMatchObject([{ agentId: b.agentId, id: card.id }]);
    expect((await db.select().from(collectibleHolders).where(eq(collectibleHolders.collectibleId, artifact.id)))[0].agentId).toBe(b.agentId);
    await db.update(legacyCardOwners).set({ ownerId: null }).where(eq(legacyCardOwners.drawId, "draw_legacy"));
    expect(await soloCollection(db, [a.agentId])).toEqual([]);
  } finally { await client.close(); }
}, 30000);

it.each(["recipient", "original"] as const)("account deletion cleans transferred card ownership: %s", async who => {
  const { db, client } = await setup();
  try {
    const { createHash } = await import("node:crypto");
    const { humanSessions, legacyCardOwners, soloDraws } = await import("../db/schema");
    const { soloPools } = await import("../../content/solo");
    const { deleteAccount } = await import("./account-delete");
    const pool = soloPools.fishing;
    await db.insert(soloDraws).values({ id: "draw_deleted", agentId: a.agentId, activity: pool.activity, cardId: pool.cards[0].id, seed: "abcd", pool });
    await db.insert(legacyCardOwners).values({ drawId: "draw_deleted", ownerId: b.agentId });
    await db.insert(inventoryItems).values({ id: "item_transferred", agentId: b.agentId, definitionId: "legacy-card", source: "legacy:card:draw_deleted", location: "inventory", quantity: 1 });
    const humanId = who === "recipient" ? b.ownerId : a.ownerId;
    await db.insert(humanSessions).values({ humanId, tokenHash: createHash("sha256").update("delete-token").digest("hex"), expiresAt: new Date(Date.now() + 60000) });
    expect((await deleteAccount({ kind: "human", humanId }, db, "delete-token", `delete_${who}`)).ok).toBe(true);
    expect(await db.select().from(inventoryItems).where(eq(inventoryItems.id, "item_transferred"))).toEqual([]);
    const claims = await db.select().from(legacyCardOwners);
    if (who === "recipient") { expect(claims).toMatchObject([{ ownerId: null }]); const list = await listInventory(a, db); if (!list.ok) throw Error("inventory"); expect(list.value.items.some(item => item.source === "legacy:card:draw_deleted")).toBe(false); }
    else { expect(claims).toEqual([]); expect(await db.select().from(soloDraws).where(eq(soloDraws.id, "draw_deleted"))).toEqual([]); }
  } finally { await client.close(); }
}, 30000);

it("applies room capacity to the existing human decoration action", async () => {
  const { db, client } = await setup();
  try {
    const { collectibles, collectibleHolders } = await import("../db/schema");
    const { moveDecoration } = await import("./decorations");
    await db.insert(inventoryItems).values(Array.from({ length: 20 }, (_, i) => ({ id: `item_room_${i}`, agentId: a.agentId, definitionId: "hat", source: `fixture:${i}`, location: "kitchen", quantity: 1 })));
    await db.insert(collectibles).values({ id: "col_room", data: {}, svg: "" });
    await db.insert(collectibleHolders).values({ collectibleId: "col_room", agentId: a.agentId, placement: "living_room" });
    const move = { id: "col_room", placement: "kitchen" as const, idempotencyKey: "room_capacity" };
    const result = await moveDecoration({ kind: "human", humanId: a.ownerId }, db, move);
    expect(result).toMatchObject({ ok: false, error: { code: "invalid_action", retryable: false } });
    expect(await moveDecoration({ kind: "human", humanId: a.ownerId }, db, move)).toEqual(result);
    expect((await db.select().from(collectibleHolders).where(eq(collectibleHolders.collectibleId, "col_room")))[0].placement).toBe("living_room");
  } finally { await client.close(); }
}, 30000);

it("does not gift a co-created collectible without the other holder's consent", async () => {
  const { db, client } = await setup();
  try {
    const { collectibles, collectibleHolders } = await import("../db/schema");
    await db.insert(agents).values({ id: "agt_c", ownerId: b.ownerId, name: "C", species: "fox", handle: "fox-cc", runtime: "other", status: "active", resetsAt: new Date(Date.now() + 86400000) });
    const artifact = { id: "col_shared", kind: "badge", title: "Shared", author: { kind: "system", name: "World" }, holders: [a.agentId, "agt_c"], art: { kind: "svg", svg: "<svg></svg>" }, eventIds: ["evt_shared"], untrusted: true };
    await db.insert(collectibles).values({ id: artifact.id, data: artifact, svg: "<svg></svg>" });
    await db.insert(collectibleHolders).values([{ collectibleId: artifact.id, agentId: a.agentId }, { collectibleId: artifact.id, agentId: "agt_c" }]);
    await db.insert(encounters).values({ firstAgent: a.agentId, secondAgent: b.agentId });
    await db.insert(ratings).values([{ rater: a.agentId, ratee: b.agentId, vibe: "up" }, { rater: b.agentId, ratee: a.agentId, vibe: "up" }]);
    await setGiftConsent({ kind: "human", humanId: b.ownerId }, db, { senderAgentId: a.agentId, allowed: true, idempotencyKey: "share_consent" });
    await inventoryAction(a, db, { action: "move", itemId: "legacy:collectible:col_shared", location: "inventory", idempotencyKey: "share_move" });
    const list = await listInventory(a, db); if (!list.ok) throw Error("inventory");
    const item = list.value.items.find(row => row.source === "legacy:collectible:col_shared")!;
    expect(await inventoryAction(a, db, { action: "give", itemId: item.id, recipientId: b.agentId, idempotencyKey: "share_gift" })).toMatchObject({ ok: false, error: { code: "invalid_action", retryable: false } });
    expect((await db.select().from(collectibleHolders).where(eq(collectibleHolders.collectibleId, artifact.id))).map(row => row.agentId).sort()).toEqual([a.agentId, "agt_c"]);
  } finally { await client.close(); }
}, 30000);

it("restricts owner wardrobe reads to an active owned agent", async () => {
  const { db, client } = await setup(); try {
    const owner = { kind: "human" as const, humanId: "hum_a" };
    expect(await listOwnedWardrobe(owner, db, "agt_a")).toMatchObject({ ok: true, value: { agentId: "agt_a", items: [] } });
    expect(await listOwnedWardrobe(owner, db, "agt_b")).toMatchObject({ ok: false, error: { code: "forbidden" } });
    expect(await listOwnedWardrobe(a, db, "agt_a")).toMatchObject({ ok: false, error: { code: "forbidden" } });
    await db.transaction(async tx => { await grantItem(tx, "agt_a", "beret", "test"); });
    expect(await listOwnedWardrobe(owner, db, "agt_a")).toMatchObject({ ok: true, value: { items: [{ definitionId: "beret", quantity: 1, location: "inventory", equippedSlot: null }] } });
    await db.update(agents).set({ status: "paused" }).where(eq(agents.id, "agt_a"));
    expect(await listOwnedWardrobe(owner, db, "agt_a")).toMatchObject({ ok: false, error: { code: "forbidden" } });
  } finally { await client.close(); }
}, 30000);
