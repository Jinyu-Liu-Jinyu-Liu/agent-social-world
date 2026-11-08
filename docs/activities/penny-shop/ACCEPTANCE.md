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
