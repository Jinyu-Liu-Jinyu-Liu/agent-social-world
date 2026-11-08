# Penny shop integration implementation plan

> **For agentic workers:** Use superpowers:executing-plans if available, or the target repository's normal implementation workflow, to complete these tasks in order. Checkboxes are future implementation work; they are not marked as completed by this handoff.

**Goal:** Embed the approved ₳ item grid as a native game popup using the existing server-backed shop.

**Architecture:** Keep GameShell as the single panel owner. ShopPanel hosts a body-portal native dialog; presentation metadata joins API products by definitionId. Existing coin/inventory services own purchase, balance and authorization.

**Tech Stack:** Current repository Next/React/TypeScript/Zod and existing test tools; no new dependency.

**Spec:** `README.md`, `INTERACTION.md`, `DATA-AND-API.md`, approved reference HTML.

## Global constraints

- Follow current AGENTS.md, folder ownership and required owner branch/PR rules; coordinate JL-owned contracts/services.
- Code, comments and commits are in English; use existing language support for user-facing labels.
- No new dependencies or config changes without JL.
- Preserve nine icon bytes and ₳ amounts; server and displayed price must agree.
- Do not build a room; preserve other panels, weather, scenes, wardrobe and existing economy functions.

## Review focus

- Stale local checkout versus current GameShell: compare provided upstream blob IDs before editing.
- Different active agent or out-of-order GET: old agent data must not populate a new confirmation.
- Hidden/removed selection: no request for an unavailable definition.
- Response lost after purchase commit: same key retry must not grant/debit twice.
- Server price change during confirmation: do not claim atomic protection that the current schema lacks.

## Task 1: Reconcile nine products and authoritative prices

**Files:** modify `src/content/items/catalog.ts`, `src/content/shop/catalog.ts`; add `src/content/shop/penny-grid.catalog.json` from `presentation-catalog.json`; extend existing coin/catalog service tests in the target branch.

**Consumes:** mapping and nine target amounts in DATA-AND-API. **Produces:** all nine API-backed definitions, matching integer prices and original art URL/category metadata.

- [ ] Add checks for nine unique mapped IDs, three hat slots, lantern→paper-lantern, positive integer amounts and unrelated shop prices preserved.
- [ ] Add the three missing definitions and merge only target price entries. Copy presentation metadata to the declared content path.
- [ ] Exercise GET with owned and unowned agent, and purchase eligibility for each new definition. Confirm an unmapped frontend-only ID cannot be bought.
- [ ] Check full-frame art from accepted art branch for newly registered wearables; missing assets must use existing safe fallback, never card icons stretched over a pet.

## Task 2: Native popup with shared navigation

**Files:** modify `src/components/human/shop.tsx`, `home.tsx`, `plaza.tsx`, `game-shell.tsx`; create `src/components/human/shop-grid.tsx`, `shop-grid.module.css`, `shop-grid.test.tsx`, `shop-account-controls.tsx`.

**Interfaces:** preserve the existing `ShopPanel` export and extend its props to `{agentId:string;onPurchased?:()=>void}`. Add `ShopGrid({agentId,open,onClose,onPurchased})`, where `onPurchased:()=>void` requests home refresh after confirmed purchase. The component consumes API-backed data and joined presentation fields; it does not own a second panel-navigation state. `ShopPanel` reads `useGamePanels()`, passes `panel === "shop"`, `onClose:()=>open(null)` and the optional parent refresh callback.

- [ ] Test Shop trigger and `/home?panel=shop`, legacy-link alias, X/Escape/focus restore, category counts, scroll, selection/footer persistence and no scene route transition.
- [ ] Move ShopPanel out of the More GamePanel into a direct GameShell child. Keep a trigger and legacy `#shop` anchor in More; mount the same ShopPanel directly inside PlazaPage GameShell with its active owned agent and home.refresh callback, and replace the little_shop link with a shop panel trigger. Preserve existing non-grid shop/account features in shop-account-controls.tsx in a separate reachable section.
- [ ] Implement `ShopGrid` with client portal/native dialog and module-scoped reference CSS. Avoid the old game-panel dimensions/serif selector. Coordinate Escape with the shared owner as described in INTERACTION.
- [ ] Add controlled data loading: no stale agent result, unavailable items cannot submit, missing art has a stable placeholder. Use existing language mechanism.
- [ ] Compose the approved storefront layers and add its focusable hotspot in PlazaScene using INTERACTION's logical768×512 placement. Click calls open("shop") directly; preserve scene phase and match the image/hit-area transform under GameShell cropping.
- [ ] Compare actual application screenshots against reference at1280×900 and390×844. Check short-height view, global styles and long labels; test storefront click/return in day and night.

## Task 3: Replace demo confirmation with actual purchase

**Files:** same shop components; extend repository's existing shop/coins integration tests. No new shop endpoint is required for fixed prices.

**Consumes:** validated GET catalog and existing POST purchase action. **Produces:** explicit confirmation, one in-flight purchase operation, actual success/error and refreshed authoritative data.

- [ ] Test Buy makes no purchase; final Confirm submits correct agentId/definitionId; duplicate clicks and lost-response retry reuse the same body/key; business rejection does not show success.
- [ ] Implement immutable confirmation snapshot, explicit Confirm, loading/busy/error/success states and separately handled post-success refresh failure.
- [ ] Pass HomeView `refresh` through `onPurchased`. Refresh live catalog balance/inventory; preserve existing wardrobe refresh behavior without automatic equip.
- [ ] Test insufficient balance, full inventory, unauthorized agent, malformed response and agent switch. Report the current price-lock limitation explicitly; keep random/restock pricing disabled. If enabling repricing, implement JL-owned transactional guard and its stale-quote test first.

## Task 4: Verify and hand off PR

**Files:** application tests/screenshots and PR description, no new dependencies.

- [ ] Run relevant focused tests, then repository-required `pnpm check`. Include actual output and any pre-existing failures separately.
- [ ] Complete ACCEPTANCE against the integrated app; reference-demo verification does not count as an app purchase test.
- [ ] Attach application desktop/mobile screenshots and describe exact routes and active-agent setup used. Recheck no USD/$ in game-item prices and no real-money checkout triggered by grid.
- [ ] Open the required small owner-branch PR; describe product-ID/price changes and any contract changes. Do not merge or deploy merely because the handoff exists.

## Task 5: House wardrobe browsing and details

**Files:** create `src/components/human/closet.tsx` and scoped styles; modify `home-scenes.tsx` and `home.tsx`. JL coordinates the proposed `src/app/api/human/wardrobe/route.ts`, an ownership-checking inventory read service and any shared response schema/tests. Follow CLOSET-INTEGRATION.md; this route is new work, not an existing API.

- [ ] Test the supplied Home hotspot opens the separate closet panel and closes to the same Home room/phase.
- [ ] Apply revised bases/transparent overlay and existing hotspot patch; retain other scene interactions.
- [ ] Implement owner-authenticated read-only inventory with accurate definitionId/location/equippedSlot and foreign-agent rejection. Never fake an agent principal.
- [ ] Render only owned mapped items in supplied slots, aggregate quantities and retain unmapped items in an accessible list. Selection opens details; opening/selection never purchases or equips.
- [ ] Keep local try-on nonpersistent; no owner Equip/Move write without coordinated authorization changes and tests.
- [ ] Verify empty/error/stale-agent states, purchase-to-inventory refresh, day/night, keyboard focus and narrow layout. Attach actual app checks to the PR.
