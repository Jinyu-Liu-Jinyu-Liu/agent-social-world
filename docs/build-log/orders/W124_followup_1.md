Follow-up (coordinator decision on the wardrobe art contract; teammates are drawing to it now):
1. Each accessory image is a full-frame overlay: a 128×96 transparent PNG drawn on top of the pet frame `public/assets/penny-demo/assets/animation/pet-0-idle.png`. Render it in exactly the same box as the pet frame (same size and position, inside the same mirrored container) with `image-rendering: pixelated`. Drop the slot boxes and `object-fit` for wardrobe images.
2. File names: `public/assets/wardrobe/<itemId>.png`, shared by all nine looks. An optional per-look variant `public/assets/wardrobe/<itemId>--pet-<n>.png` (n = 0–8) wins when it exists. Keep a per-look px offset table as fallback tuning (convert your current % offsets to px on 128×96).
3. Layer order, bottom to top: pet, bag, outfit, scarf, glasses, hat.
4. One static image per item across idle, walk, board, fly and sleep; hide accessories where they clearly do not fit and say where.
5. Missing image: nothing on the pet in the world; the outline placeholder only inside the wardrobe panel.
6. `src/content/items/catalog.ts` stays the single manifest.
Also finish anything your previous report listed as not done. Update tests, full `pnpm -s check` + e2e, commit. Report ≤5 lines.
