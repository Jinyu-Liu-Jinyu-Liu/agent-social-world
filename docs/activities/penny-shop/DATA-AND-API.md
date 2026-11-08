# Existing data and API wiring

## Existing server contract: verified on GitHub main

`GET /api/human/shop?agentId=<encoded agent ID>` uses the signed-in human principal and validates ownership. Its response is the value object, not an `{ok,value}` service wrapper:

```ts
type ShopResponse = {
  balance: number;
  dailyLimit: number;
  paymentsEnabled: boolean;
  inventory: Array<{ id: string; name: string; quantity: number }>;
  items: Array<{ id: string; name: string; price: number }>;
};
```

The response may contain extra item-definition fields. Existing `shop.tsx` validates the above shape with Zod. Preserve validation, `credentials: "same-origin"`, no-store fetching, meaningful loading/error states and ownership checks.

Purchase uses the existing endpoint and request schema:

```ts
POST /api/human/shop
Content-Type: application/json

{
  action: "purchase",
  input: { agentId, definitionId, idempotencyKey }
}
```

Current successful response: `{ summary: string }`. HTTP failure follows the repository's structured API-error envelope; read its `error.message`/retryable handling rather than assuming a top-level `message`. Handle malformed responses and network failures as failures. Do not display raw server receipt text as HTML. Format current balance and price as ₳ locally; existing internal names `coins`, ledger and contract fields need no cosmetic rename.

Existing other actions: `{action:"allowance",input:{agentId,dailyLimit,idempotencyKey}}` and `{action:"gift",input:{agentId,itemId,recipientId,idempotencyKey}}` on the same endpoint. The inventory `itemId` is an owned inventory-row ID; `definitionId` is a catalog product ID. Never interchange them. Preserve these existing features outside the compact buying grid.

Existing `/api/human/checkout` is a separate real-money test payment flow gated by `paymentsEnabled`. The grid does not invoke it. Do not change a real USD charge label into ₳. Do not add payment dependencies or enable payments for this integration.

## Nine-item mapping and price reconciliation

| Demo ID | Server definitionId | UI category | Approved ₳ target | Current main price | Required integration |
| --- | --- | --- | ---: | ---: | --- |
| hat | hat | Hats | 25 | 20 | Reconcile server price to25 |
| glasses | glasses | Accessories | 35 | 20 | Reconcile to35 |
| scarf | scarf | Accessories | 20 | 20 | Keep20 |
| bag | bag | Accessories | 30 | 25 | Reconcile to30 |
| outfit | outfit | Clothes | 30 | 40 | Reconcile to30 |
| beret | beret | Hats | 25 | absent | Add definition and price |
| beanie | beanie | Hats | 15 | absent | Add definition and price |
| flower-crown | flower-crown | Hats | 20 | absent | Add definition and price |
| lantern | paper-lantern | Decor | 5 | 15 | Keep existing definition, reconcile to5 |

These are design targets for a coordinated integration, not changes already applied to main. Add the three missing entries to `src/content/items/catalog.ts` as category `wearable`, rarity `common`, stackSize1, slot`hat`; preserve their distinct IDs. Merge only the nine relevant price entries into `src/content/shop/catalog.ts`, preserving other items, rewards and coin packs. Do not replace either entire catalog with demo JSON. Let the API supply actual prices to the UI after deployment. Join presentation fields by `definitionId`, never by array position or translated name.

`presentation-catalog.json` supplies the explicit mapping, original image URL, ordering and target price. The remaining old server products have no approved art/category mapping in this demo: keep them reachable via the existing general shop/other section, and do not silently remove their definitions or inventory. The approved compact grid contains these nine only.

The UI's nine icons are 128×128 display images. Full-frame wearable overlays are separate128×96 files. All530 accepted PNGs from the earlier `feat/penny-accepted-wardrobe-art` / commit `9b165eb` are included directly in this branch, with unchanged image bytes. No second art checkout or old source-code cherry-pick is required. See ANIMATION-COVERAGE.md for supported poses and intentional exclusions. Preserve `wardrobe.tsx`'s pet-specific/shared fallback and layer order bag→outfit→scarf→glasses→hat. Lantern decoration uses existing `paper-lantern`; do not add an unsupported wearable slot for it.

## Pricing, retry and confirmation boundaries

The demo's default amounts are fixed. Do not enable its optional localStorage/seed helper for real purchases: that code is a prototype restock helper, not a trusted price oracle. There is no reroll on scroll, filter, reopen, rerender, selection or confirmation. If restocks are later implemented, generate and persist prices on the server, then return them through the existing catalog API.

**Current limitation:** `OwnerPurchaseSchema` has no `expectedPrice`, `quoteId` or catalog-version field. `purchase()` reads the current `shopPrices` under its transaction. The existing API therefore cannot guarantee that a price changed during confirmation is rejected. A frontend-only snapshot or preflight GET cannot make that guarantee atomic.

For the fixed-price first integration, deploy matching server catalog and UI together, revalidate before showing confirmation, and do not change price configuration while active confirmations may exist. If strict price-lock protection or changing/restock prices is required, JL must add a backward-compatible owner expected-price/version guard to the contract and transactional purchase service before enabling repricing. The service must compare under the purchase transaction, reject stale values before debit/grant, include the quote expectation in the idempotency payload hash, and require the user to review a fresh quote. This is a required follow-up for dynamic prices, not an already available request parameter; the current strict schema rejects invented fields.

For each final purchase generate one key. A double click, response timeout or transport retry of that same purchase reuses its key and exact body. Do not regenerate a key inside the retry callback. A successful response triggers authoritative refresh; a failed refresh must not cause resubmitting the already successful purchase. Separate purchase status from refresh status. A deliberate new purchase after resolving the previous operation gets a new key.

## Closet relationship

The home closet is an owned-item browsing/equipment surface, not a second sale catalog. Purchase grants inventory through the existing server; it does not automatically move to closet or equip. Keep the current inventory service's locations and slot validation. Existing world equipment view is `/api/world/wardrobe?agentId=…`; it is not an owner purchase endpoint. Current main has agent-authenticated inventory endpoints and InventoryPanel, but no complete human-session wardrobe read API. The inventory service rejects human equip/move. CLOSET-INTEGRATION.md defines the proposed read-only owner view task and preserves the existing mutation boundary; do not treat its proposed route as already implemented.

All retained closet slots/placement/hotspot patches and separate day/night transparent props are included at public/assets/penny-kit/home/. The art-reference/README.md explains their exact rendering. Never use `preview/*with-items*.png` as an interactive production background or bake purchased items into a single PNG.
