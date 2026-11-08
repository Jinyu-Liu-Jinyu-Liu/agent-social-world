# Penny shop — simple item grid

This preview opens on the approved Village Plaza. Clicking the little shop opens the scrollable equipment-style shop dialog directly; there is no shop-interior screen or transition. It is a standalone, dependency-free HTML/CSS/JavaScript artifact. It does not connect to payments, deduct funds, change inventory, or claim a completed purchase.

## Open

Open `index.html` in a modern browser and click the little shop on the left of the Plaza. On narrow screens, the additional **Shop** button opens the same dialog. The catalog is embedded in the HTML so a direct file opening works without a fetch request. For local HTTP preview, from this directory run:

```sh
python3 -m http.server 8765 --bind 127.0.0.1
```

Then open `http://127.0.0.1:8765/`. Day is the default. Use `http://127.0.0.1:8765/?time=night` to preview the approved night Plaza. No installation or build is needed.

## Behavior

- The transparent shop hotspot opens the native grid dialog directly. X or Escape closes it, preserving the same day/night Plaza and returning focus to the actual opener. The hotspot is keyboard accessible; narrow screens also provide a 112×48 px Shop button.
- All / Hats / Clothes / Accessories / Decor filter the existing nine items. Four hats, one sweater, three accessories and one decor item are mapped in `catalog.json`.
- The item area scrolls vertically while the selected name and purchase-preview button stay in the footer. Clicking an item updates both.
- **Buy for ₳N** opens a confirmation preview with a locked copy of the selected name and price. **Back to shop** returns to browsing. **Close preview** closes the dialog. There is no payment submission or success state.
- Prices remain fixed through scrolling, filtering, resizing, selecting, reopening and confirmation. Random pricing is not enabled and there is no restock or random-price UI.

## Prices and sources

`catalog.json` preserves the research catalog version, checked-at times, USD source examples, category-analogue scope, suggested integer ranges and pricing caveats. The display currency is `GAME_CREDIT` with the symbol `₳`; `sourceCurrency: "USD"` identifies internal research amounts. No dollar equivalence or exchange rate is implied. Displayed amounts are game-credit design suggestions numerically anchored to checked US retail pages, not live merchant quotes or offers for these illustrated game items. See also `pricing-research.md`.

| Item | Display price |
| --- | --- |
| Bucket hat | ₳25 |
| Round glasses | ₳35 |
| Scarf | ₳20 |
| Backpack | ₳30 |
| Autumn sweater | ₳30 |
| Beret | ₳25 |
| Knit beanie | ₳15 |
| Flower crown | ₳20 |
| Festival lantern | ₳5 |

If a later integration enables seeded ranges, follow the retained `randomPricing` rules: generate once for an explicit new catalog/restock version, persist by version and item ID, and lock an accepted quote through confirmation. Never reroll on ordinary UI events.

## Layout and integration

Desktop dialog width is 720 px, with 24 px horizontal and 32 px vertical padding. Header 48 px, category row 40 px, scroll area 380 px, footer 52 px, with 16 px vertical gaps. The three columns use 212×176 px cards and 12 px gaps; each original image occupies a 96×96 px box, name 16 px and price 20 px. Narrow viewports use two flexible columns and horizontally scrollable categories.

Penny colors: paper `#fffbed`, card `#f6f0db`, line `#bbae8f`, ink `#604331`, sage `#768465`. Font stack: `ui-rounded, 'SF Pro Rounded', 'Helvetica Neue', sans-serif`.

Nine item files in `assets/` are unchanged copies of the approved 128×128 PNG icons. The two `plaza-with-shop-day/night.png` assets are byte-identical copies of the approved Plaza previews. No new room artwork or interior navigation is included. For application integration, use `catalog.json` as the data source and replace the preview-only buy handler with the application's authorized quote/payment flow. The standalone HTML embeds the current catalog in `#catalog-data`; if editing prices, update that embedded JSON together with `catalog.json`.

## Checks actually completed

Chrome was used to open the local HTTP preview and check:

- Desktop at 1280×900: dialog 720×634 px; cards exactly 212×176 px; three columns; viewport 380 px with content height 556 px; all nine original PNGs loaded.
- Scroll overflow: selecting the last item moved the item viewport to `scrollTop=176`, displaying the final row while the footer stayed fixed.
- Hats / Clothes / Accessories / Decor returned 4 / 1 / 3 / 1 items.
- Selecting Round glasses changed the footer to **Buy for ₳35**. Its confirmation preview showed the same ₳35 and the no-payment message. Returning, filtering, scrolling and reopening retained the same nine prices.
- Escape and X closed the dialog; focus returned to Shop.
- Narrow view at 390×844: two 154 px columns, 358 px dialog width, no horizontal item overflow, all images loaded and footer visible.
- No captured Chrome error or warning logs. JavaScript syntax check passed. Static checks confirmed the embedded catalog matches `catalog.json`, all expected integer prices and source URLs are retained, and all copied PNG bytes match the originals.

These checks cover a browser preview, not a real checkout or application integration. No automated test suite was added for this small artifact.

Screenshots:

- `screenshots/shop-desktop.jpg`
- `screenshots/shop-mobile.jpg`
- `screenshots/shop-confirmation.jpg`

## Figma editable design

[Open the editable equipment-grid popup](https://www.figma.com/design/PcRfOOKQJFLIStaSrvVAdF?node-id=4-14). The dialog uses reusable item-card instances, editable labels/prices, original PNG fills and a vertical-scrolling viewport. A Shop launcher opens the overlay and X closes it. The HTML preview supplies the Plaza hotspot and the fully exercised filters/selection/confirmation behavior; those actions are not all wired in the Figma prototype.

Figma export could not render the source system rounded font, so this design uses Nunito as an explicit rounded fallback. The HTML retains the original ui-rounded stack. `figma-shop.png` is the verified post-fix export.

## Optional restock-range helper

`price-range.js` exports `generatePriceBook(catalog, restockId, seed)` and `loadOrCreatePriceBook(storage, catalog, restockId, seed)`. It generates integer game-credit prices inside the researched ranges once for an explicit restock and persists the book by catalog/restock ID. A different seed does not replace an already persisted book. The helper returns the catalog currency and symbol and namespaces persisted books by those values. The preview keeps its reviewed default prices; this helper is an integration option, not a refresh-on-scroll behavior. Copy the displayed price into the purchase quote and retain it through confirmation.

Checks: nine integer prices within bounds, identical seed output, and persistence across a repeated restock call with a different seed all passed.

## Style comparison

See `STYLE-CHECK.md` for the scoped Penny comparison, unchanged icon verification, exact UI colors and font fallback. The companion art delivery preserves the approved Plaza and wardrobe assets. The obsolete shop-interior artwork has been removed; the shop flow is Plaza → item grid → the same Plaza.

## Current game-credit update

All visible prices, the header marker, item accessible names, selection button and confirmation quote now use **₳**. Catalog/item currency is `GAME_CREDIT`, symbol `₳`. `sourceCurrency: "USD"`, `observedUsd` and `sourceRationale` preserve US retail research strictly as internal reference; there is no exchange-rate claim. Numeric default prices are unchanged.

A fresh targeted Chrome check verified all nine display/ARIA prices, **Buy for ₳35** matching the **₳35** Round glasses confirmation, no dollar symbol/USD/dollar wording in the visible dialog, and the mobile labels. Desktop, mobile and confirmation screenshots were refreshed. This currency update did not repeat the entire earlier interaction suite. See `verification.json` → `currencyUpdate`.

## Plaza → grid entry update

The approved Plaza art is preserved without pixel changes. `plaza-placement.json` records the original 768×512 coordinate space and hotspot: left 2.083333%, top 26.171875%, width 14.583333%, height 21.484375%. The hotspot is a transparent, focusable `#open-shop` button. No room image is loaded between the Plaza and item grid. The default is day; `?time=night` selects the night asset without adding a time control.

Fresh Chrome checks: day and night hotspots opened the existing nine-item grid directly; the list scrolled to the last item (`scrollTop=176` on desktop); X/Escape closed to the same Plaza with focus restored to the hotspot. At 390×844 the hotspot measured 49.875×48.984 px, the supplementary Shop button 112×48 px, and the grid retained two columns. Both mobile button and Enter on the hotspot opened the grid; closing restored focus to the corresponding opener. Prices and grid styling were not changed.

Additional screenshots: `screenshots/plaza-day.jpg`, `plaza-night.jpg`, `plaza-mobile.jpg`, and `shop-night.jpg`. The desktop/mobile grid and confirmation screenshots were also refreshed against the Plaza background.
