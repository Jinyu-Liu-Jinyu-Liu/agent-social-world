# Codex task W4-3: a closet at home, and the view inside it

Players keep what they buy in a closet at home. Clicking the closet opens it and shows the stored clothes and accessories.

Deliver:
1. Closet furniture for the living room: `public/assets/penny-kit/home/closet-day.png` and `closet-night.png` — transparent props at the living-room scale (`sofa-v3-day/night.webp`, 1086×724), a charming wooden wardrobe with two doors, small brass handles, maybe a hat box on top, matching her furniture wood ramps and outline. Placement: read `src/components/human/home-scenes.tsx` to find the living-room furniture hit regions (sofa, bookcase, lamp, mailbox, door, coffee table, etc.) and choose a spot on the floor/wall line that does not cover or overlap any of them and keeps the walkable floor clear (the right wall area near the lamp/basket, or left of the bookcase, are candidates — verify). Write `public/assets/penny-kit/home/closet-placement.json`: `{ "room":"living_room", "image":{"w":1086,"h":724}, "overlay":{"leftPct","topPct","widthPct"}, "hotspot":{"leftPct","topPct","widthPct","heightPct"} }`. Preview `.art-scratch/w4-3/living-room-with-closet-day.png` / `-night.png`.
2. Closet interior view: `public/assets/penny-kit/home/closet-inside-day.png` and `closet-inside-night.png` — what you see when the wardrobe doors are open, filling the room view (1086×724, front view, same finish and room recipe): open doors at the sides, a hanging rail with wooden hangers, a top shelf, two or three small cubbies, hat hooks or a hat peg row, a small drawer row for small accessories, a little mirror on the inside of a door, warm lighting (night: interior lamp glow). Leave clear spots where the UI will place owned items (the same icons `public/assets/wardrobe/icons/<id>@2x.png`): scarf and outfit on hangers, hats on hooks/shelf, glasses and flower crown in a cubby/drawer tray, bag and lantern on a lower shelf/hook. Empty spots must still look nice when the player owns nothing yet.
3. `public/assets/penny-kit/home/closet-slots.json`: per item id `{ "xPct","yPct","scale" }` (bottom-centre anchor), plus `"hanger": true` for items that hang.
4. Previews (review only): `.art-scratch/w4-3/closet-inside-full-day.png` / `-night.png` with all 9 icons placed, and `-empty` versions.
5. `docs/activities/penny-kit-compare/closet-compare.png`: the closet prop in her living room and the closet interior next to her room, same scale, day and night.

Print both JSON files at the end.

---
## Context and rules for scene art (read first)

Repo: ~/Developer/agent-social-world (branch feat/penny-wardrobe-art is checked out; that is fine — you only add new files under `public/assets/penny-kit/` and `docs/activities/penny-kit-compare/`, they will go into a separate branch later). Read AGENTS.md first.

The art must be indistinguishable from the artist Penny's. Before drawing, read:
- `docs/activities/penny-style-guide.md` (measured rules: palette, 2 px warm-brown outlines darkened from the fill's own hue — never black or grey, 5-step ramps, top-front light, 1 px highlights, edge alpha, pixel density per asset class, room camera/perspective and scale, and the **day → night formula**: per-channel darken toward blue-violet R≈0.63R−18, G≈0.47G+7, B≈0.51B+16, warm lamp pools #fbbb67/#fedd92 painted back in, sun shafts removed, windows #061537),
- `public/assets/penny-kit/palette.json`,
- her originals in `public/assets/penny-demo/assets/`: `plaza-day/night.webp` (768×512), rooms `sofa-v3`, `kitchen-v3`, `storage-v3` day/night (1086×724), `props/*.png`, pets `animation/pet-<n>-idle.png` (128×96, for scale),
- the live screens `docs/activities/w106-live-preview/*.png` (to see UI labels/buttons that sit over the art).

**Room recipe** (from the guide): her rooms behave like art drawn at about half resolution and upscaled smoothly. Draw at 543×362, upscale 2× (bicubic), add light grain, then redraw key outlines at full size with 1–2 px lines and visible 1–4 px steps on diagonals. Match her camera: the same wall/floor horizon height, three-quarter front view and furniture scale as `sofa-v3` (a pet sprite renders at ~1.43 room px per sprite px in the living room). Reusing, cropping and recomposing her own pixels (floorboards, wall texture, rugs, plants, lamps, wood) is encouraged for consistency.

Tools: Python 3 + Pillow (it can read/write WebP). No new repo dependencies. Generator scripts and scratch files go in `.art-scratch/<your-task>/` (git-ignored). Deterministic, re-runnable.

Every delivered raster ≤ 300 KiB (quantise/optimise; if a 1086×724 PNG cannot fit, deliver `.webp` like her rooms and say so). No text, letters, numbers or logos baked into the art (the UI prints labels and prices). No shopkeeper or people.

Review loop, at least 3 rounds: put your art side by side with her originals at the same scale (day and night), look at it, criticise against the guide (outline colour/width, tone count, grain, perspective, scale, lighting), fix, repeat. Save the final comparison to `docs/activities/penny-kit-compare/<name>-compare.png` (≤ 300 KiB).

Do NOT git commit or push. Do not edit any existing file.
