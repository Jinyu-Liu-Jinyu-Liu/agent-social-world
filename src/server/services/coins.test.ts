import { afterEach, describe, expect, it } from "vitest";
import Stripe from "stripe";
import { eq } from "drizzle-orm";
import { migrate } from "drizzle-orm/pglite/migrator";
import { createTestDb } from "../db/client";
import { agents, coinLedger, humans, inventoryItems } from "../db/schema";
import { awardActivity, balance, creditCoins, purchase, setAllowance } from "./coins";
import catalog from "../../content/shop/penny-grid.catalog.json";
import { items } from "../../content/items/catalog";
import { shopPrices } from "../../content/shop/catalog";
import { checkout, handleStripeEvent, paymentsEnabled } from "./payments";

async function setup() {
  const connection = createTestDb(); const { db } = connection;
  await migrate(db, { migrationsFolder: "./src/server/db/migrations" });
  await db.insert(humans).values({ id: "hum_a", email: "a@example.test", passwordHash: "unused", publicName: "A", latitude: 0, longitude: 0, placeLabel: "Here", plazaRangeKm: 5 });
  await db.insert(agents).values({ id: "agt_a", ownerId: "hum_a", name: "A", species: "fox", handle: "fox-aa", runtime: "other", status: "active", resetsAt: new Date(Date.now() + 86400000) });
  return connection;
}
const human = { kind: "human" as const, humanId: "hum_a" };
const agent = { kind: "agent" as const, agentId: "agt_a", ownerId: "hum_a" };
const original = { flag: process.env.ASW_TEST_PAYMENTS, key: process.env.STRIPE_SECRET_KEY, webhook: process.env.STRIPE_WEBHOOK_SECRET };
afterEach(() => { for (const [key, value] of Object.entries({ ASW_TEST_PAYMENTS: original.flag, STRIPE_SECRET_KEY: original.key, STRIPE_WEBHOOK_SECRET: original.webhook })) { if (value === undefined) delete process.env[key]; else process.env[key] = value; } });
describe("coin economy", () => {
  it("awards each source once, prevents overspend and replays purchases without granting twice", async () => {
    const { db, client } = await setup(); try {
      await db.transaction(async tx => { await tx.select().from(agents).where(eq(agents.id, agent.agentId)).for("update"); await awardActivity(tx, agent.agentId, "act_1"); await awardActivity(tx, agent.agentId, "act_1"); });
      expect(await balance(db, agent.agentId)).toBe(35);
      const request = { agentId: agent.agentId, definitionId: "hat", idempotencyKey: "buy_hat_01" };
      const first = await purchase(human, db, request); expect(first.ok).toBe(true); expect(await purchase(human, db, request)).toEqual(first);
      expect(await purchase(human, db, { ...request, definitionId: "scarf" })).toMatchObject({ ok: false, error: { code: "conflict" } });
      expect(await balance(db, agent.agentId)).toBe(10);
      expect(await purchase(human, db, { ...request, idempotencyKey: "buy_hat_02" })).toMatchObject({ ok: false });
      expect((await db.select().from(inventoryItems)).length).toBe(1);
      expect(await balance(db, agent.agentId)).toBe(10);
    } finally { await client.close(); }
  }, 30000);
  it("enforces owner authorization, allowance and earned-only spending", async () => {
    const { db, client } = await setup(); try {
      await db.transaction(async tx => { await creditCoins(tx, agent.agentId, "test:pack", 100, "payment_test"); });
      expect((await purchase(agent, db, { agentId: agent.agentId, definitionId: "hat", idempotencyKey: "agent_buy_1" })).ok).toBe(false);
      expect((await setAllowance(agent, db, { agentId: agent.agentId, dailyLimit: 100, idempotencyKey: "bad_allow" })).ok).toBe(false);
      expect((await setAllowance(human, db, { agentId: agent.agentId, dailyLimit: 25, idempotencyKey: "allow_01" })).ok).toBe(true);
      expect((await purchase(agent, db, { agentId: agent.agentId, definitionId: "hat", idempotencyKey: "agent_buy_2" })).ok).toBe(false);
      await db.transaction(async tx => { await awardActivity(tx, agent.agentId, "act_1"); });
      expect((await purchase(agent, db, { agentId: agent.agentId, definitionId: "hat", idempotencyKey: "agent_buy_3" })).ok).toBe(true);
      const { choreographyEvents } = await import("../db/schema");
      expect((await db.select().from(choreographyEvents)).map(row => (row.cue as { action: string }).action)).toEqual(["purchase"]);
      expect((await purchase(agent, db, { agentId: agent.agentId, definitionId: "bookmark", idempotencyKey: "agent_buy_4" })).ok).toBe(false);
      expect(await balance(db, agent.agentId)).toBe(110);
    } finally { await client.close(); }
  }, 30000);
  it("registers the approved products at server prices and grants distinct definitions", async () => {
    const { db, client } = await setup(); try {
      await db.transaction(async tx => { await creditCoins(tx, agent.agentId, "test:approved", 1000, "test"); });
      expect(new Set(catalog.items.map(item => item.definitionId)).size).toBe(9);
      for (const item of catalog.items) {
        expect(shopPrices[item.definitionId]).toBe(item.targetPrice);
        expect(items[item.definitionId]).toBeDefined();
        const request = { agentId: agent.agentId, definitionId: item.definitionId, idempotencyKey: `approved_${item.id}` };
        const result = await purchase(human, db, request); expect(result.ok).toBe(true); expect(await purchase(human, db, request)).toEqual(result);
      }
      expect((await db.select().from(inventoryItems)).map(row => row.definitionId).sort()).toEqual(catalog.items.map(item => item.definitionId).sort());
      for (const id of ["beret", "beanie", "flower-crown"]) expect(items[id]).toMatchObject({ category: "wearable", slot: "hat", stackSize: 1 });
      expect(shopPrices["gift-box"]).toBe(12);
    } finally { await client.close(); }
  }, 30000);
  it("disables missing and live keys and verifies test signatures and session replay", async () => {
    const { db, client } = await setup(); try {
      delete process.env.STRIPE_SECRET_KEY; delete process.env.STRIPE_WEBHOOK_SECRET; process.env.ASW_TEST_PAYMENTS = "1";
      expect(paymentsEnabled()).toBe(false);
      expect(await checkout(human, db, { agentId: agent.agentId, pack: "small", idempotencyKey: "checkout_1" }, "http://localhost:3000")).toMatchObject({ ok: false, error: { message: "Test payments are not enabled." } });
      process.env.STRIPE_SECRET_KEY = "sk_live_never_use"; process.env.STRIPE_WEBHOOK_SECRET = "whsec_fixture"; expect(paymentsEnabled()).toBe(false);
      process.env.STRIPE_SECRET_KEY = "sk_test_fixture";
      const stripe = new Stripe(process.env.STRIPE_SECRET_KEY);
      const event = { id: "evt_test_123", type: "checkout.session.completed", livemode: false, data: { object: { id: "cs_test_123", object: "checkout.session", livemode: false, payment_status: "paid", currency: "usd", amount_total: 199, metadata: { agentId: agent.agentId, ownerId: human.humanId, pack: "small" } } } };
      const raw = JSON.stringify(event), signature = stripe.webhooks.generateTestHeaderString({ payload: raw, secret: process.env.STRIPE_WEBHOOK_SECRET });
      expect((await handleStripeEvent(db, raw, "invalid")).ok).toBe(false); expect(await balance(db, agent.agentId)).toBe(0);
      expect((await handleStripeEvent(db, raw, signature)).ok).toBe(true); expect((await handleStripeEvent(db, raw, signature)).ok).toBe(true);
      expect(await balance(db, agent.agentId)).toBe(100); expect((await db.select().from(coinLedger)).length).toBe(1);
      await db.insert(agents).values({ id: "agt_b", ownerId: human.humanId, name: "B", species: "fox", handle: "fox-bb", runtime: "other", status: "active", resetsAt: new Date(Date.now() + 86400000) });
      const changed = JSON.stringify({ ...event, id: "evt_second", data: { object: { ...event.data.object, metadata: { ...event.data.object.metadata, agentId: "agt_b" } } } });
      const changedSig = stripe.webhooks.generateTestHeaderString({ payload: changed, secret: process.env.STRIPE_WEBHOOK_SECRET });
      expect((await handleStripeEvent(db, changed, changedSig)).ok).toBe(true); expect(await balance(db, "agt_b")).toBe(0);
      const live = JSON.stringify({ ...event, livemode: true }); const liveSig = stripe.webhooks.generateTestHeaderString({ payload: live, secret: process.env.STRIPE_WEBHOOK_SECRET });
      expect((await handleStripeEvent(db, live, liveSig)).ok).toBe(false); expect(await balance(db, agent.agentId)).toBe(100);
    } finally { await client.close(); }
  }, 30000);
});
