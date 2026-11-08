# Style check for the current item grid

This check covers only the current shop-grid and recent shop/wardrobe assets, not all historical images.

- The primary references are the project's `penny-style-guide.md`, `palette.json` and original Penny scenes. Stardew Valley provides only a warm rural direction, clustered detail and clear object silhouettes; it does not change Penny's camera or pixel density.
- The nine item images are the approved 128×128 transparent PNGs. Per-file SHA-256/byte comparisons match; they were not redrawn, given extra noise or replaced with generated images.
- The interface uses Penny's existing UI colors: paper `#fffbed`, card `#f6f0db`, line `#bbae8f`, brown heading `#604331`, sage `#768465`. Whitespace lets the items carry the detail; controls have no added wood grain or distressed noise.
- Opening the preview first shows the approved Plaza. Clicking the shop on the left directly opens a scrollable equipment-style grid, with image, name and integer game-credit price (₳) in that order. Entering a shop room is not required. Desktop uses three columns; narrow screens use two.
- HTML retains the system rounded-font stack. The source system font exported incorrectly in Figma, so Figma uses the rounded Nunito fallback whose visible rendering was verified. This is an explicit approximation, not a claim of exact identity to Penny's font.
- See the companion delivery's `penny-ui-kit-polished/docs/style-audit.md` for wood-material/night-lighting revisions and per-image comparisons. Approved Plaza day/night images retain their original files. Old shop-interior images were removed from this delivery; the current flow is Plaza → grid popup → original Plaza.

Independent checks: embedded data matches catalog.json, all nine original image bytes match, every display price is an integer within its range, and JavaScript syntax passes. See verification.json for browser interaction records and pricing-research.md for price sources.

Currency update: the header marker, item prices, selection button, confirmation and accessible names all use `₳`; display currency is `GAME_CREDIT`. Dollar retail data remains only in internal research fields such as `sourceCurrency: "USD"`; it does not imply conversion between game credits and dollars. Numeric prices are unchanged.

Entry update: the approved Plaza day/night PNGs are reused with identical file bytes and no art edits. A transparent hotspot covers the left storefront using the original placement percentages. Clicking it directly opens the existing item grid; closing returns to the original Plaza. There is no interior transition. Day is the default; `?time=night` is for previewing night. Grid styling and game-credit prices are unchanged.
