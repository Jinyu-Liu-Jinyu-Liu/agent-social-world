# Accepted wearable assets and animation coverage

The branch includes all530 previously accepted accessory PNGs from commit `9b165ebf6213a3d783f28f822de584afa426f13a`, preserving their bytes. Current main had only the wardrobe README, so the images are bundled directly here to avoid a missing-art dependency. `accepted-wardrobe-assets.json` records the original blobs and image hashes.

## Actual coverage

- 77 flat128×96 full-frame overlays: shared versions and accepted pet-specific variants.
- 435 pose overlays under `public/assets/wardrobe/frames/`, for **glasses, scarf, bag, lantern and outfit only**.
- 18 standalone card icons:64×64 and128×128 for nine items.
- The four hat-item frame directories are not included. `beret--pet-2.png` through `beret--pet-5.png` are also excluded pending review. A missing variant is not approval to use an unrelated shared fit.

For supported non-hat pose assets, the path is `frames/<item>/pet-<look>-<frame>.png`. Looks0–5 cover `idle`, `sleep`, `walk-0` through `walk-3`, and `board-0` through `board-3`; owl looks6–8 cover `idle`, `sleep`, `walk-0` through `walk-3`, and `fly-0` through `fly-2`. These are authored two-dimensional poses, not a general arbitrary-angle or skeleton deformation system. Do not claim full direction support beyond the images that actually exist.

## Current loader versus future integration

`avatars.tsx` resolves the body's `actualFrame` and passes it to `WardrobeLayers`. Current `wardrobe.tsx` selects only the flat shared/pet-specific image and uses `frame` to hide accessories during sleep. Thus available per-frame art is not automatically activated by copying the files.

If implementing motion-aware wearables, share the body's resolved look/frame/facing state with all accessory layers. Resolve an explicitly supported pose image first, then an explicitly reviewed fallback for that pose; never run independent animation timers for each garment. Retain the full128×96 canvas, common mirroring and scene transform, and apply shared-art offsets only to the shared fallback, not to already fitted pose/pet-specific art.

Treat sleep, owl flight and front/back occlusion as distinct fit cases. The accepted pose files need in-context playback verification before replacing the existing conservative sleep-hide behavior. Static hat fallbacks require a reviewed per-pose anchor strategy or additional art; unsupported beret looks stay excluded. Do not enable lantern as a new wearable slot merely because art exists: the shop maps it to the existing paper-lantern decoration definition.

The shop and house-wardrobe browsing interaction can be integrated without changing motion behavior. Full dynamic outfit coverage is a separate, clearly bounded implementation/fit acceptance task. No three-dimensional modeling or renderer replacement is required or proposed.
