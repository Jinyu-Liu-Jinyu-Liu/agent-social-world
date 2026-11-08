import { createHash } from "node:crypto";
import { and, eq } from "drizzle-orm";
import Stripe from "stripe";
import { apiError, type Principal } from "../../contracts";
import { coinPacks } from "../../content/shop/catalog";
import { actionRequests, agents } from "../db/schema";
import { creditCoins } from "./coins";
import type { Db } from "./types";

export function paymentsEnabled() {
  return process.env.ASW_TEST_PAYMENTS === "1" && !!process.env.STRIPE_SECRET_KEY?.startsWith("sk_test_") && !!process.env.STRIPE_WEBHOOK_SECRET?.startsWith("whsec_");
}
export async function checkout(principal: Principal, db: Db, input: { agentId: string; pack: string; idempotencyKey: string }, origin: string) {
  if (principal.kind !== "human") return { ok: false as const, error: apiError("forbidden") };
  if (!paymentsEnabled()) return { ok: false as const, error: { ...apiError("temporarily_unavailable"), message: "Test payments are not enabled." } };
  const pack = Object.hasOwn(coinPacks, input.pack) ? coinPacks[input.pack] : undefined;
  if (!pack) return { ok: false as const, error: apiError("invalid_action") };
  const [agent] = await db.select().from(agents).where(eq(agents.id, input.agentId));
  if (!agent || agent.ownerId !== principal.humanId || agent.status !== "active") return { ok: false as const, error: apiError("forbidden") };
  const base = new URL(origin);
  if (!process.env.APP_BASE_URL && !["localhost", "127.0.0.1"].includes(base.hostname)) return { ok: false as const, error: apiError("temporarily_unavailable") };
  if (base.protocol !== "https:" && !(base.protocol === "http:" && ["localhost", "127.0.0.1"].includes(base.hostname))) return { ok: false as const, error: apiError("invalid_action") };
  // Retain the request fingerprint without storing Stripe's checkout URL or token.
  // Stripe retains idempotency keys for at least 24 hours; after 23 hours we
  // refuse to retry an uncertain request rather than risk creating a second session.
  const fingerprint = createHash("sha256").update(JSON.stringify(["checkout", input.agentId, input.pack, base.origin])).digest("hex");
  const claim = await db.transaction(async tx => {
    const [created] = await tx.insert(actionRequests).values({ actorKind: "human", actorId: principal.humanId, idempotencyKey: input.idempotencyKey, requestHash: fingerprint, status: "pending" }).onConflictDoNothing().returning();
    if (created) return true;
    const [old] = await tx.select().from(actionRequests).where(and(eq(actionRequests.actorKind, "human"), eq(actionRequests.actorId, principal.humanId), eq(actionRequests.idempotencyKey, input.idempotencyKey)));
    return !!old && old.requestHash === fingerprint && old.status === "pending" && Date.now() - old.createdAt.getTime() < 23 * 60 * 60 * 1000;
  });
  if (!claim) return { ok: false as const, error: apiError("conflict") };
  const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!);
  const key = createHash("sha256").update(`${principal.humanId}:${input.idempotencyKey}`).digest("hex");
  const session = await stripe.checkout.sessions.create({ mode: "payment", allowed_payment_method_types: ["card"], line_items: [{ quantity: 1, price_data: { currency: "usd", unit_amount: pack.cents, product_data: { name: `${pack.coins} demo coins` } } }], metadata: { agentId: agent.id, ownerId: principal.humanId, pack: input.pack }, success_url: `${base.origin}/home?checkout=success`, cancel_url: `${base.origin}/home?checkout=cancelled` }, { idempotencyKey: key });
  if (session.livemode || !session.url) return { ok: false as const, error: apiError("temporarily_unavailable") };
  return { ok: true as const, value: { url: session.url } };
}
export async function handleStripeEvent(db: Db, raw: string, signature: string) {
  if (!paymentsEnabled()) return { ok: false as const, error: apiError("temporarily_unavailable") };
  let event: Stripe.Event;
  try { event = new Stripe(process.env.STRIPE_SECRET_KEY!).webhooks.constructEvent(raw, signature, process.env.STRIPE_WEBHOOK_SECRET!); }
  catch { return { ok: false as const, error: apiError("forbidden") }; }
  if (event.livemode) return { ok: false as const, error: apiError("forbidden") };
  if (event.type !== "checkout.session.completed" && event.type !== "checkout.session.async_payment_succeeded") return { ok: true as const };
  const session = event.data.object;
  if (session.livemode || session.payment_status !== "paid") return { ok: true as const };
  const packId = session.metadata?.pack ?? "";
  const pack = Object.hasOwn(coinPacks, packId) ? coinPacks[packId] : undefined;
  const agentId = session.metadata?.agentId, ownerId = session.metadata?.ownerId;
  if (!pack || !agentId || !ownerId || session.currency !== "usd" || session.amount_total !== pack.cents || !session.id.startsWith("cs_test_")) return { ok: false as const, error: apiError("invalid_action") };
  return db.transaction(async tx => {
    const [agent] = await tx.select().from(agents).where(eq(agents.id, agentId)).for("update");
    if (!agent || agent.ownerId !== ownerId || agent.status !== "active") return { ok: false as const, error: apiError("forbidden") };
    await creditCoins(tx, agentId, `stripe:${session.id}`, pack.coins, "payment_test");
    return { ok: true as const };
  });
}
