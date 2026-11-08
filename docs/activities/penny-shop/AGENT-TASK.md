# Assignment for the integration agent

Integrate the approved Penny equipment-grid shop into Agent Social World. Read this directory's README, INTERACTION, DATA-AND-API and IMPLEMENTATION-PLAN before editing. Inspect current repository/folder AGENTS.md; coordinate shared backend/contracts work with JL and preserve unrelated work.

Preserve the approved reference HTML's layout and original nine PNGs. Open it at `/demos/penny-shop-grid/index.html` for comparison; editable Figma is linked in README. Build native React UI in `src/components/human/`, using the existing `ShopPanel`, `GameShell` and human shop API. The player opens a popup over the current scene, selects/filter/scrolls items and sees ₳ amounts. Clicking the Plaza storefront must directly open the scrollable grid over the same Plaza; X/Escape returns to that Plaza. No room images are included or permitted as a transition. Do not put a complete-page screenshot into the UI.

Implement the interaction state and shared panel ownership described in INTERACTION. Keep the existing gift, allowance and any enabled real-money account functions reachable separately; they do not belong in the compact item grid. Real-money charges must retain truthful units in their separate flow, not be relabeled ₳.

Use `presentation-catalog.json` for art/category/order/display-name mapping. The server is authoritative for sale eligibility and price. First reconcile the backend's existing prices with the nine approved targets and add the three missing hat definitions. `lantern` maps to the existing `paper-lantern`. Do not silently show a demo price while charging a different server price. Do not map every hat to `hat` and grant the wrong item. Display only API-backed purchasable definitions; absent items are unavailable until registration is complete.

The demo Buy button only previews a confirmation. Production requires an explicit final Confirm that calls the existing purchase action once, keeps the same idempotency key on transport retries, refreshes authoritative balance/inventory and reports actual errors. Review DATA-AND-API's current lack of a server price-lock field before enabling changing/restock prices. Do not treat a local storage price as a server-authorized quote.

The earlier accepted530 PNGs are already included under public/assets/wardrobe/; no second branch checkout is needed for full128×96 equipment sprites. The nine 128×128 card PNGs are icons, not pet overlay sprites. Preserve existing wardrobe layer order, variants and ownership checks. Buying an item does not automatically equip it.

Complete ACCEPTANCE.md, attach desktop/mobile screenshots and report actual `pnpm check` results. The handoff's verification proves package integrity and past demo behavior; it is not proof that your application integration works. Keep changes on the repository's required owner branch and open a reviewable PR. This assignment does not authorize production deployment or merging.

Integrate the home wardrobe browsing/details flow according to CLOSET-INTEGRATION.md and review ANIMATION-COVERAGE.md. The missing owner read API is an explicit JL-owned implementation task, not an existing endpoint; persistent equip/move must not bypass the current agent-principal boundary. Start from PULL-AND-INTEGRATE.md.
