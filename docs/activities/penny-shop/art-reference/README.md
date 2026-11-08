# Penny art: storefront and polished wardrobe package

**The shop uses the separately delivered `shop-grid` scrollable item-grid popup.** This package no longer includes a shop room, room item-placement images, hanger layers or their generator. There is no shop-interior flow to integrate.

## Package contents

- Transparent day/night Plaza storefront PNGs, placement data, a compatible bench mask and Plaza previews.
- Day/night living-room bases, a separate transparent wardrobe, empty wardrobe-interior backgrounds, item slots and hotspot patches.
- The nine original item icons, existing coin/tag graphics, and wardrobe/storefront comparison sheets.

The approved Plaza, storefront, wardrobe and item icons retain their exact pre-cleanup bytes. This round only removed unused shop-room files and organized the integration instructions; retained PNG pixels were not edited. See `file-manifest.tsv` for the exact inventory and `validation-polished.json` for current verification.

## Wardrobe integration

Use `public/assets/penny-kit/home/living-room-day/night.png` together with the separate transparent `home/closet-day/night.png`. The furniture overlay is a full 1086×724 transparent canvas. Position it according to `closet-placement.json`; do not independently crop or rescale the wardrobe.

The `hotspotOverrides` in `closet-placement.json` remain authoritative: remove the old bookshelf hotspot, move the original lamp's corresponding hotspot, and add the wardrobe entry. Other original hotspots remain unchanged. The wardrobe-interior view uses `closet-inside-day/night.png`, with original item icons composed according to `closet-slots.json`.

Keep each complete 128×128 item canvas and bottom-center anchor; do not crop transparent margins: `n=round(128×scale)`, `left=round(xPct×1086/100−n/2)`, `top=round(yPct×724/100−n)`. Wardrobe-interior previews use nearest-neighbor resizing. Night item RGB multipliers are `[0.74,0.64,0.57]`, rounded with alpha preserved. Do not apply another warm filter to the entire background.

## Storefront and Plaza

`shop/exterior-day/night.png`, `shop/placement.json` and `shop/bench-foreground-mask.png` retain their approved versions. Follow the existing placement and bench-mask conventions. Clicking the Plaza storefront opens the item-grid popup.

The separate `shop-grid` delivery defines the popup layout, scrolling, integer prices and currency. Retained coin/tag graphics are existing auxiliary resources; the current item grid does not use them, and they do not restore a room flow. This art package does not implement purchases, payments or pricing logic.

## Materials and verification

Wardrobe materials use restrained directional grain from Penny's originals, local shading and warm reflection from the lamp on the right, while preserving silhouettes and geometry. No uniform whole-image blur was applied. `docs/style-audit.md` reviews only the retained assets. The existing wardrobe comparison is at `docs/activities/penny-kit-compare/closet-compare.png`.

The current report is `validation-polished.json`. Old validations, metrics and composite comparisons containing shop-room references have been removed. `source/style-polish/cleanup-record.json` records the deletions; `retained-png-hashes.json` demonstrates that all retained PNG bytes are unchanged. Filenames in the deletion record are cleanup evidence, not integration paths.

## Offline wardrobe-only rebuild

```sh
python3 source/style-polish/build_polished.py
```

Only Python3 and Pillow are required. The script generates wardrobe/wardrobe-interior materials, corresponding living-room and wardrobe-interior previews, and the wardrobe comparison. It does not regenerate a shop room. Reference day/night living-room images and pre-cleanup wardrobe material inputs are included under `source/style-polish/`; no network or Developer checkout is needed. The retained-asset lock table has been filtered to files that still exist.

The rebuild writes its run report to `home-build-validation.json`; `validation-polished.json` remains the full-package verification for this cleanup. Running the generator is not required to use these assets. Actual product code and production deployments were not modified.
