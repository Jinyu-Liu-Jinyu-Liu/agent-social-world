# Wardrobe layers and accepted art

Each wearable PNG uses a complete128×96 reference canvas aligned to the corresponding Penny pet image. Shared art is `<itemId>.png`; accepted pet variants use `<itemId>--pet-<n>.png`. Keep the same box and mirroring as the pet. Apply per-look fallback offsets only to shared art. Existing layer order is pet, bag, outfit, scarf, glasses, hat.

## Current application behavior

The current loader uses one flat overlay for idle, walk, board and fly, and hides all accessories on sleep frames. Missing world art is invisible; wardrobe previews use an outline placeholder. Copying pose images does not activate them automatically.

## Included accepted assets

This delivery includes530 unchanged accepted PNGs:77 flat overlays,435 pose overlays for glasses/scarf/bag/lantern/outfit, and18 card icons at64×64 and128×128. Source commit: `9b165ebf6213a3d783f28f822de584afa426f13a`.

| Item ID | English name | Existing or intended use |
| --- | --- | --- |
| hat | Bucket hat | hat slot |
| glasses | Round glasses | glasses slot |
| scarf | Scarf | scarf slot |
| bag | Backpack | bag slot |
| outfit | Autumn sweater | outfit slot |
| beret | Beret | hat slot; definition registration still required |
| beanie | Knit beanie | hat slot; definition registration still required |
| flower-crown | Flower crown | hat slot; definition registration still required |
| lantern | Festival lantern | shop display maps to paper-lantern decoration; no new wearable slot is enabled |

Pose paths use `frames/<item>/pet-<look>-<frame>.png`. The four hat-item frame directories and beret variants for looks2–5 remain excluded. Do not infer fit approval for unsupported poses/looks. `anchors.json` provides reference attachment points; owl back anchors need special care. Card icons belong in the shop/closet UI, not on the pet's128×96 frame.

Read `docs/activities/penny-shop/ANIMATION-COVERAGE.md` for exact supported frames and loader requirements, and `PULL-AND-INTEGRATE.md` in the same directory for the complete handoff. Render in the app and review motion/occlusion before enabling pose-specific wearables. Full dynamic coverage is not claimed by this art-only branch.
