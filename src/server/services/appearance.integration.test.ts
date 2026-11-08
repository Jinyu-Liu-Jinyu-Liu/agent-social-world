import { and, eq } from "drizzle-orm";
import { migrate } from "drizzle-orm/pglite/migrator";
import { describe, expect, it } from "vitest";
import { createTestDb } from "../db/client";
import { agents, appearanceEvents, humans, inventoryItems, liveVersions } from "../db/schema";
import { ownerAppearance, saveOwnerAppearance } from "./appearance";
import { inventoryAction } from "./inventory";
import { getPlazaView } from "./plaza";
import { act, look } from "./world";

const owner = { kind: "human" as const, humanId: "hum_a" };
const stranger = { kind: "human" as const, humanId: "hum_b" };
const agent = { kind: "agent" as const, agentId: "agt_a", ownerId: "hum_a" };
const other = { kind: "agent" as const, agentId: "agt_b", ownerId: "hum_b" };

describe("Dressing Room", () => {
 it("enforces ownership, location, atomic persistence, idempotency and live event visibility", async () => {
  const { db, client } = createTestDb();
  try {
   await migrate(db, { migrationsFolder: "./src/server/db/migrations" });
   for (const n of ["a", "b"]) {
    await db.insert(humans).values({ id: `hum_${n}`, email: `${n}@example.test`, passwordHash: "unused", publicName: n, latitude: 36, longitude: -78.9, placeLabel: "Here", plazaRangeKm: 5 });
    await db.insert(agents).values({ id: `agt_${n}`, ownerId: `hum_${n}`, name: `Agent ${n}`, species: "fox", handle: `fox-${n}${n}`, runtime: "other", status: "active", locationArea: "plaza", locationSpot: "fountain", resetsAt: new Date(Date.now()+86400000), ...(n === "a" ? { appearancePromptPending: true } : {}) });
   }
   await db.insert(inventoryItems).values([{ id: "item_a", agentId: "agt_a", definitionId: "hat", source: "test", location: "chest", quantity: 1 }, { id: "item_b", agentId: "agt_b", definitionId: "hat", source: "test", location: "inventory", quantity: 1 }]);
   expect(await ownerAppearance(owner, db, "agt_a")).toMatchObject({ ok: true, value: { items: expect.arrayContaining([expect.objectContaining({ id: "item_a", location: "chest" })]) } });
   await ownerAppearance(owner, db, "agt_a");
   const wardrobe = await db.select().from(inventoryItems).where(eq(inventoryItems.agentId, "agt_a"));
   expect(wardrobe.map(item => item.definitionId).sort()).toEqual(["bag", "glasses", "hat", "outfit", "scarf"]);
   expect((await ownerAppearance(stranger, db, "agt_a")).ok).toBe(false);
   expect((await ownerAppearance(agent, db, "agt_a")).ok).toBe(false);
   let scene = await look(agent, db, { cursor: { seq: "0" } }); if (!scene.ok) throw Error(scene.error.message);
   expect(scene.value.actions.some(offer => offer.type === "change_appearance")).toBe(false);
   expect((await inventoryAction(agent, db, { action: "equip", itemId: "item_a", idempotencyKey: "outside_equip" })).ok).toBe(false);
   expect((await saveOwnerAppearance(stranger, db, { agentId: "agt_a", change: { petLook: 3 }, idempotencyKey: "not_owner" })).ok).toBe(false);
   expect((await saveOwnerAppearance(owner, db, { agentId: "agt_a", change: { petLook: 3, slots: { hat: "item_b" } }, idempotencyKey: "wrong_item" })).ok).toBe(false);
   expect((await db.select().from(agents).where(eq(agents.id, "agt_a")))[0].petLook).toBeNull();
   await db.update(agents).set({ locationSpot: "place_dressing_room" }).where(eq(agents.id, "agt_a"));
   await db.update(agents).set({ locationSpot: "place_dressing_room" }).where(eq(agents.id, "agt_b"));
   await db.insert(inventoryItems).values(Array.from({ length: 20 }, (_, i) => ({ id: `item_full_${i}`, agentId: "agt_b", definitionId: "lake-fish", source: `test:${i}`, location: "inventory", quantity: 1 })));
   const otherScene = await look(other, db, { cursor: { seq: "0" } });
   expect(otherScene.ok).toBe(true);
   await Promise.all([ownerAppearance(stranger, db, "agt_b"), ownerAppearance(stranger, db, "agt_b")]);
   const otherItems = await db.select().from(inventoryItems).where(eq(inventoryItems.agentId, "agt_b"));
   expect(otherItems.filter(item => item.source === "starter").map(item => item.definitionId).sort()).toEqual(["bag", "glasses", "outfit", "scarf"]);
   scene = await look(agent, db, { cursor: { seq: "0" } }); if (!scene.ok) throw Error(scene.error.message);
   const offer = scene.value.actions.find(item => item.type === "change_appearance"); if (!offer) throw Error("missing appearance offer");
   const before = (await db.select().from(liveVersions).where(eq(liveVersions.key, "plaza")))[0].version;
   const request = { sceneId: scene.value.sceneId, n: offer.n, text: JSON.stringify({ petLook: 5, slots: { hat: "item_a" } }), idempotencyKey: "dress_agent" };
   const saved = await act(agent, db, request); expect(saved.ok).toBe(true); expect(await act(agent, db, request)).toEqual(saved);
   expect((await db.select().from(agents).where(eq(agents.id, "agt_a")))[0].petLook).toBe(5);
   expect((await db.select().from(inventoryItems).where(eq(inventoryItems.id, "item_a")))[0].equippedSlot).toBe("hat");
   expect((await db.select().from(appearanceEvents).where(eq(appearanceEvents.agentId, "agt_a")))).toHaveLength(1);
   expect(BigInt((await db.select().from(liveVersions).where(eq(liveVersions.key, "plaza")))[0].version)).toBeGreaterThan(BigInt(before));
   const visible = await getPlazaView(stranger, db); expect(visible.ok && visible.value.appearanceEvents?.some(e => e.agentId === "agt_a" && e.spot === "place_dressing_room")).toBe(true);
   const dismiss = { agentId: "agt_a", dismissPrompt: true, idempotencyKey: "skip_prompt" };
   expect((await saveOwnerAppearance(owner, db, dismiss)).ok).toBe(true); expect((await saveOwnerAppearance(owner, db, dismiss)).ok).toBe(true);
   expect((await db.select().from(agents).where(eq(agents.id, "agt_a")))[0].appearancePromptPending).toBe(false);
   const change = { agentId: "agt_a", change: { petLook: 7, slots: { hat: null } }, idempotencyKey: "owner_change" };
   expect((await saveOwnerAppearance(owner, db, change)).ok).toBe(true);
   expect((await db.select().from(inventoryItems).where(and(eq(inventoryItems.agentId, "agt_a"), eq(inventoryItems.id, "item_a"))))[0].equippedSlot).toBeNull();
   expect((await ownerAppearance(owner, db, "agt_a"))).toMatchObject({ ok: true, value: { petLook: 7, promptPending: false } });
   expect((await inventoryAction(other, db, { action: "equip", itemId: "item_a", idempotencyKey: "steal_hat" })).ok).toBe(false);
   await db.update(agents).set({ locationSpot: "fountain" }).where(eq(agents.id, "agt_a"));
   const stale = await act(agent, db, { ...request, idempotencyKey: "stale_dress" }); expect(stale.ok).toBe(false);
  } finally { await client.close(); }
 }, 30000);
});
