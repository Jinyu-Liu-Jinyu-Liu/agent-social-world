# Interaction and visual contract

## Shared state and entry points

Use one owner for whether the shop is open: `useGamePanels().panel === "shop"`. Both the Home Shop trigger and the Plaza shop trigger select that state in their own GameShell. Mount the same ShopPanel as a direct child on both pages so Plaza opens over Plaza. Deep links: `/home?panel=shop` and `/plaza?panel=shop`. Preserve the old `/home?panel=more#shop` link as a redirect/alias to the same state. Do not run an independent open boolean that drifts from GameShell.

Keep the existing `ShopPanel({ agentId })` export as the integration container. Mount it as a direct child of GameShell's provider, outside `GamePanel id="more"`; keep a Shop trigger/anchor in More and pass `open("shop")` from that trigger. The container returns a modal portal to `document.body`, avoiding `world-stage` overflow, aspect ratio and panel-width constraints. GameShell remains the shared navigation owner. Do not add the modal class `game-panel` or wrap it in `GamePanel`.

GameShell's global Escape handler must defer when a native modal is open; the dialog cancel handler calls `open(null)`. Otherwise Escape, focus restoration and purchase state can be processed twice. Keep focus restoration to the actual opener, not always to a fixed DOM ID. A deep-link entry has no opener; use a visible Home/Shop trigger as its fallback. Programmatic `open("shop")` must not capture an unrelated focused control as the opener.

On client mount use a native `<dialog>` with `showModal()` only when the panel is shop, and `.close()` when it leaves. Do not use only `<dialog open>`; that loses modal focus behavior. Render with `createPortal` after client mount; avoid browser globals during server rendering. Scope all shop CSS to its module. The reference HTML's global `:root`, `body`, `button`, `dialog`, `[hidden]` and media selectors must not be pasted into global app styles.

## Transitions

| Event/state | Required result |
| --- | --- |
| Open | Load existing authenticated GET for active agent; show loading, then nine API-backed cards in approved order. Keep scene visible. |
| First valid catalog | Select hat when available, otherwise first valid item. Do not select an unavailable item. |
| Filter | All/Hats/Clothes/Accessories/Decor. Counts 4/1/3/1 for the complete approved nine. Reset grid scroll to 0, preserve selected item and its footer even when filtered out. |
| Scroll | Only item viewport scrolls; header/categories/footer remain fixed. Never reroll prices or clear selection. |
| Select | Set selected item ID, one pressed card, update name and Buy for ₳N. No network purchase. |
| Buy | Copy selected item, definition ID, integer server price and agent ID to an immutable confirmation snapshot. Show image/name/₳ amount and explicit final Confirm + Back. Do not debit on selection or opening confirmation. |
| Back | Clear confirmation snapshot and return to browsing with selection/category retained. |
| Final Confirm | One request in flight; disable repeated submission. Keep its idempotency key for retry of the same operation. Server alone grants/debits. |
| Success | Show success only after a successful response. Refresh shop balance/inventory and relevant home/wardrobe data; stay in shop until dismissed. Purchase does not auto-equip. |
| Failure | Show actual failure, preserve chosen item and price for review. A transport retry reuses the operation's key. After a completed business rejection, refresh/review and start a new operation with a new key. |
| X/Escape | Close modal through shared panel owner and restore opener focus. Do not cancel-and-resubmit an in-flight purchase on close/reopen; retain its operation until resolved, then refresh before another purchase. |
| Reopen | Same mounted agent retains category/selection and price. Clear abandoned confirmation; fetch authoritative data and reconcile a removed selection. |
| Active agent changes | Invalidate old confirmation; ignore/abort stale GET results. Load new agent's balance/catalog, reset to a valid selection. Never submit a previous agent's captured operation for the new agent. |
| Missing art | Keep card dimensions, show an accessible neutral placeholder. Never borrow a different item's image without an explicit mapping. |

The standalone demo stops at confirmation preview and has no final purchase action. Its footer behavior, filter/selection and snapshots are the reference; real-purchase states above are integration requirements, not claims about the demo.

## Exact approved layout

Use reference `index.html` CSS values as the source of truth; Figma is the editable visual reference.

| Property | Reference |
| --- | --- |
| Desktop modal | width 720px, max-width calc(100vw - 32px), max-height calc(100svh - 32px), padding 32px 24px, radius 24px |
| Desktop measured modal | 720×634px at viewport 1280×900 |
| Vertical spacing | 16px; header48, categories40, viewport380, footer52 |
| Cards | three 212×176px columns; gap12; image96×96; name16/20px; price20/24px |
| Narrow breakpoint | max-width710px; two flexible columns, padding24px 16px, radius20; categories horizontally scroll |
| Narrow measured | 390×844 viewport: modal358px, two154px cards, no horizontal item overflow |
| Short viewport | max-height765px: vertical padding24; grid height min(380px, max(180px, calc(100svh - 300px))) |
| Colors | paper#fffbed, card#f6f0db, line#bbae8f, ink#604331, sage#768465 |
| Typography | ui-rounded, 'SF Pro Rounded', 'Helvetica Neue', sans-serif; use existing app font availability |
| Images | original full128×128 canvas, contain96×96, pixelated as reference; do not crop transparent margins |
| Currency | ₳ + integer, e.g. ₳25; header₳, footer Buy for ₳25; no decimals or USD hint |

Avoid the existing `.game-panel h2` serif rule and old narrow sidebar chrome affecting this modal. Layer the modal above rail/top/scene via native dialog top layer. Respect `prefers-reduced-motion`; retain an obvious `focus-visible` indicator.

Use native buttons, `aria-pressed` for categories/selection, dialog label, close accessible name, and accessible item names including ₳ price. Escape closes, Tab stays in the modal, Back/Confirm have sensible focus, and closing restores focus. All labels use the existing app language mechanism; preserve source English as fallback. Test longer Chinese labels at narrow size before claiming parity.

## Plaza storefront entry: mandatory direct path

The approved path is **Plaza day/night → click storefront → scrollable shop grid → X/Escape → same Plaza**. There is no intermediate illustrated interior, loading room or indoor scene. Both phases share the same hotspot and modal; the ₳ grid stays unchanged.

Read `public/assets/penny-kit/shop/placement.json`: the logical Plaza canvas is768×512; storefront overlay left1.041667%, top17.1875%, width22.916667%; clickable hotspot left2.083333%, top26.171875%, width14.583333%, height21.484375%. The storefront artwork is176×200px; preserve its aspect ratio. Use a transparent, keyboard-focusable button with an accessible Shop label, visible focus/hover state and a44px touch target/fallback on narrow screens. Its click calls the shared `open("shop")`. Keep the original opener for close-focus restoration.

Production composition: existing Penny plaza base day/night, approved `exterior-day/night.png` at storefront placement, existing actors and approved `bench-foreground-mask.png` with established z-order (shop47, bench51; preserve actor depth). All layers and hit areas must use the **same logical scene rectangle**. The current GameShell uses cover-cropped scene images; percentage coordinates must not be attached to a different outer viewport. Use a shared3:2 inner scene rectangle fitted within the stage, or an explicitly identical cover transform for the art, actors and hit testing. Test the actual door/button alignment on desktop and narrow screens.

The standalone demo uses the approved composite Plaza preview as its illustration reference, with `?time=night` selecting night. Production uses separate scene layers so live actors remain live; the demo composite is not a new interior background.
