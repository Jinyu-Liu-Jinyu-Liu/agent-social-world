# Wardrobe layers and accepted art


Each transparent PNG is a 128 × 96 full-frame overlay aligned to `public/assets/penny-demo/assets/animation/pet-0-idle.png`. Name shared art `<itemId>.png`; an optional `<itemId>--pet-<n>.png` (n = 0–8) takes precedence. Use the item IDs in `src/content/items/catalog.ts` as the manifest. Images use the same box and mirroring as the pet, with pixelated rendering; only shared fallback art receives the manifest's per-look pixel offsets. Layer order is pet, bag, outfit, scarf, glasses, hat. One static overlay is used for idle, walk, board and fly; all accessories are hidden on sleep frames because those sprites curl away from the upright reference. Missing art is invisible in world scenes and shown as an outline only in the wardrobe panel.

# Wardrobe accessory art

Penny-style pixel accessories for the nine pet looks, drawn to the team hand-off spec (JL, 2026-11-07). The current loader uses static upright overlays; the per-frame art below is available for future integration.

## Items

| id | 中文 | English | slot | notes |
| --- | --- | --- | --- | --- |
| `hat` | 渔夫帽 | Bucket hat | hat | first batch |
| `glasses` | 圆眼镜 | Round glasses | glasses | first batch |
| `scarf` | 围巾 | Scarf | scarf | first batch |
| `bag` | 背包 | Backpack | bag | first batch |
| `outfit` | 秋季毛衣 | Autumn sweater | outfit | first batch |
| `beret` | 贝雷帽 | Beret | hat | extra |
| `beanie` | 毛线帽 | Knit beanie | hat | extra |
| `flower-crown` | 花冠 | Flower crown | hat | extra |
| `lantern` | 节日灯笼 | Festival lantern | decoration | Shop display maps to the existing `paper-lantern` definition; no wearable slot is enabled. |

Stacking order, bottom to top: pet → bag → outfit → scarf → glasses → hat.

## Files

All rasters are transparent RGBA PNG, no anti-aliasing, each well under 300 KiB.

- `<id>.png` — 128×96, drawn on `public/assets/penny-demo/assets/animation/pet-0-idle.png` (golden retriever). Same canvas as the pet frame: stack it at the same position and size.
- `<id>--pet-<n>.png` — 128×96 variant for look n (1–8), drawn on `pet-<n>-idle.png`. This accepted batch includes variants for looks 1–8 for every item except `beret`, whose looks 2–5 remain in a separate review batch. Head, neck and back positions differ per look. A variant takes priority over `<id>.png`; do not treat a missing beret variant as a fit approval for that look.
- `frames/<id>/pet-<n>-<frame>.png` — optional per-frame keyframes (128×96) for `glasses`, `scarf`, `bag`, `lantern`, and `outfit` only in this accepted batch, covering every pose, so the accessory can follow the animation exactly or be strung into an animation. `idle` equals the flat variant. Looks 0–5: `idle sleep walk-0..3 board-0..3`; looks 6–8 (owls): `idle sleep walk-0..3 fly-0..2`. This folder is additive; a loader that uses only the flat files can ignore it.
- `icons/<id>.png` (64×64) and `icons/<id>@2x.png` (128×128) — the item on its own, for shop and closet displays.
- `anchors.json` — measured attachment points for every look and frame in the 128×96 grid: `head`, `eyes`, `eyeL`/`eyeR`, `earL`/`earR`, `neck`, `back`, `hand`, `headWidth`, `headTilt`. Note: `back` is unreliable for owls 6–8 (it points at the chest).

Looks: 0 golden retriever, 1 dachshund, 2 German shepherd, 3 Maine coon, 4 Siamese, 5 Persian, 6 snowy owl, 7 barn owl, 8 great grey owl. Art faces the same way as the pet PNGs; mirroring is done in code.

## Batch scope

This batch contains 530 accepted accessory PNGs: 77 flat overlays, 435 pose overlays for the five non-hat items, and 18 standalone icons. The four hat-item frame directories and `beret--pet-2.png` through `beret--pet-5.png` are intentionally omitted pending separate review. Supporting anchors, palette, style references, and preview sheets accompany the art.

## How the art handles ears and poses

- Floppy ears (looks 0, 1): hats sit on the skull and the ears hang out under the brim or cuff.
- Upright ears (looks 2–5): hats enclose both ears, with two soft ear bumps in the crown, so no ear pokes through. Owls (6–8) have no ears; hats sit on the flat crown.
- Hat sizes are proportional to each look's measured skull width, so they look the same size on every pet.
- Keyframes add small secondary motion: the scarf tail and lantern swing on walk frames, glasses slide to the nose tip when asleep, the lantern is set down beside a sleeping pet, and owls hold it in their talons when flying.

## Style

Drawn to match Penny's pets. Outlines are 2 px warm brown, darkened from the fill's own hue, never black or grey. Shading uses a 5-step ramp lit from the top-front, with 1 px highlights and her edge-alpha rule. See `docs/activities/penny-style-guide.md`. Sheets in `docs/activities/wardrobe-previews/` are review-only visual references, not the shipped inventory. In particular, `idle-hats.png` shows the omitted berets for looks 2–5 and may predate their latest redraw. The shipped inventory is the file list described above.

See `docs/activities/penny-shop/ANIMATION-COVERAGE.md` for the accepted exclusions and current loader coverage. The four hat pose directories and beret looks 2–5 remain excluded pending review.
