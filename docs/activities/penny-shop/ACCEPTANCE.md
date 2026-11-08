# Integration acceptance

These are checks for the future application integration, not results already obtained. Past reference-demo checks are in `/demos/penny-shop-grid/verification.json`.

- [ ] Home Shop opens centered popup over existing game; Plaza and old shop link reach the same popup; no new room, iframe or flattened UI image.
- [ ] Desktop1280×900:720px modal, three212×176px cards,380px item viewport, fixed footer. Mobile390×844:358px modal, two154px cards, no horizontal item overflow. Short-height dialog stays usable.
- [ ] Original9 card PNGs match `asset-manifest.json`; art, names, order, Penny colors and rounded UI match reference. Document any intentional localized text reflow.
- [ ] Filters return4/1/3/1; selection and footer persist when the item is filtered out. Scroll exposes all9; reopening does not reroll price.
- [ ] Every amount, accessible item name, balance and confirmation uses₳ and an integer. No USD/dollar conversion or decimal cents in item grid.
- [ ] API returns9 distinct mapped products at target prices; lantern buys paper-lantern; beret/beanie/flower-crown grant their actual definitions. Displayed and server debit amounts match.
- [ ] Buy only opens confirmation; final Confirm makes one purchase. Duplicate submit and retry after a lost response cannot double debit/grant. Inventory/balance are refreshed from server.
- [ ] No fake success on HTTP/network/schema failures, insufficient funds, unavailable item, full inventory or forbidden agent. Success followed by refresh failure does not retry purchase.
- [ ] Active-agent switch and out-of-order response cannot cross-contaminate quote, balance or inventory. In-flight operation survives modal close without duplicate resubmission.
- [ ] X/Escape, keyboard focus trap/return, long translated labels and reduced-motion work with GameShell. No hidden sidebar focus target wins over the dialog.
- [ ] Other panels, gifting, allowance, scenes and existing equipment rendering remain functional. Real-money top-up remains separate, truthful and gated. No new dependency was introduced.
- [ ] Backend static-price coordination documented; dynamic pricing remains disabled unless transactional quote/expected-price protection is implemented and tested.
- [ ] Actual `pnpm check` results and app screenshots attached to PR. No production deployment implied by design acceptance.

- [ ] Click the actual storefront on both Plaza day and night: grid opens immediately, scrolls, and closes to the identical Plaza phase; no room image or interior asset request. Verify hotspot alignment against the logical scene after viewport cropping.

- [ ] Complete the house wardrobe browsing/details checks in CLOSET-INTEGRATION.md, including private ownership, quantity/ID mapping, same-room return and no implicit equip.
- [ ] Use ANIMATION-COVERAGE.md to distinguish available pose assets from activated/verified loader support. Unsupported hats/looks remain excluded.

## Integration evidence (2026-11-08)

- The isolated signed-in browser flow opens the Plaza shop, checks the 720px desktop and 358px phone dialogs, filters while retaining selection, opens and backs out of confirmation, closes with Escape, and opens the empty Home wardrobe. It uses the actual app and an isolated PGlite database; no purchase or payment is fabricated by the browser flow.
- Screenshots: [desktop shop](screenshots/shop-desktop.png), [phone shop](screenshots/shop-phone.png), [desktop empty wardrobe](screenshots/closet-desktop.png), [phone empty wardrobe](screenshots/closet-phone.png). The scenes reflect the local solar phase at capture.
- Service tests exercise all nine server prices/definition IDs and idempotent purchase replay, as well as owner, foreign-owner, agent-principal, empty and inactive-agent wardrobe reads. Component tests cover selection across filters, lost-response retry with the same key, inventory aggregation, unmapped items and stale agent responses.
- These checks do **not** establish all error states, day and night storefront paths, translated long-label layout, or full keyboard/focus behavior. The available animation files have not been newly activated or validated in motion. The acceptance boxes above remain open until their complete statements are independently verified.
- A separate funded browser run completed a real fishing activity, then confirmed a hat purchase; the server balance fell by 25 and the owner wardrobe contained exactly one unequipped hat. Command: `ASW_WEATHER_OFFLINE=1 ASW_E2E_PORT=32292 ASW_E2E_PENNY_ONLY=1 ASW_E2E_PURCHASE_ONLY=1 node scripts/e2e/browser.mjs`.
- The server uses fixed configured prices. There is no transactional expected-price or quote guard; do not enable changing/restock prices without that server-side protection. Owner wardrobe access is read-only and does not authorize equip or move.
- Browser command: `ASW_WEATHER_OFFLINE=1 ASW_E2E_PORT=32287 ASW_E2E_PENNY_ONLY=1 pnpm -s e2e:browser` passed both viewports. The initial browser run allowed the app's default weather lookup; subsequent verification used offline weather.
- Before the latest main merge, all 549 `public/assets/penny-kit/` and `public/assets/wardrobe/` files present in the handoff manifest matched their recorded SHA-256 hashes. The merge updates the wardrobe README; accepted PNGs must remain byte-identical. `verify-overlay.py` itself reports the intentionally updated `ACCEPTANCE.md` as changed; the original handoff manifest remains unchanged.
- Full `ASW_WEATHER_OFFLINE=1 ASW_CLI_TEST_PORT=0 VITEST_MAX_WORKERS=2 pnpm -s check` passed typecheck and lint (55 warnings), but was interrupted after more than 15 minutes with seven test files reporting timeouts; it is **not a pass**. Serial reruns passed `closet.test.ts`, `home-call.test.ts` and `metrics.test.ts`; `armor.integration.test.ts`, `room-talk.test.ts`, `arcade.test.ts` and `world-wake.test.ts` still timed out. Logs: `.e2e/w163-check-final.log` and `.e2e/w163-reruns.log`.
- Independent `ASW_WEATHER_OFFLINE=1 node node_modules/next/dist/bin/next build` passed. The environment used Node 26.7.0 despite the project's Node 24 engine declaration.
- After merging `origin/main` at `5c82ff1`, the ten focused test files passed all 294 tests. A fresh offline browser run on port 32295 passed desktop and phone shop/empty-wardrobe flows, then a real activity-funded purchase and unequipped wardrobe check. The four shop/closet screenshots were recaptured on this merged state. The earlier [phone loading failure](screenshots/debug-phone.png) disappeared after the test brought the browser page to the foreground; the app pauses live fetches for hidden pages.
- After the subsequent main merge at `6758845`, the 11 focused files passed all 323 tests, including the updated Home furniture anchor. An offline browser run on port 32296 again passed desktop and phone shop/empty-wardrobe flows and the real activity-funded purchase with one debit and one unequipped item. The four screenshots were recaptured on this merged state.
- On merged main snapshot `6758845`, the full check completed its tests with 219 files passed, one skipped and two failed (1,312 tests passed). Both failed again on a single-worker rerun: `choreography-migration.test.ts` inserts with the current schema against a prior database lacking `humans.location_set`; `use-live.test.ts` observes five poll calls where two are expected. These files are outside this order's change scope and require coordinator follow-up. The full check therefore did not reach its build step.
