# Codex task W4-1: the shop on the plaza map

Add a small shop to Penny's plaza so players can see it and click into it.

Deliver:
1. `public/assets/penny-kit/shop/exterior-day.png` and `exterior-night.png`: transparent overlays drawn at the plaza's pixel scale and camera (1 sprite px ≈ 1 plaza px), designed to sit on `plaza-day.webp` / `plaza-night.webp`. A cosy little boutique stall or kiosk that belongs in her plaza (she already has a striped-awning book stall top-right): small wooden shopfront, a soft striped awning in a different colour from the book stall (e.g. sage and cream), a display window or rack showing tiny hats and a scarf, a hanging sign with a hanger or coin glyph (no text), a potted plant. Night version: her night formula plus a warm lantern/window glow pool on the paving.
2. Placement: choose a corner of the plaza that is clearly visible and not hidden — not cut off by the image edge, not under the UI labels you can see in `docs/activities/w106-live-preview/plaza-desktop.png` and `plaza-mobile.png` (top-left "Live locations" chip, the "Outdoor ↗" / "Indoor ↗" chips, the bottom-left "Home" and bottom-right "Activity Room" buttons), and not covering the fountain, benches or paths agents walk on. Lower-left or upper-left behind the flower beds are candidates; check the mobile crop too. Write `public/assets/penny-kit/shop/placement.json`: `{ "image": {"w":768,"h":512}, "overlay": {"leftPct", "topPct", "widthPct"}, "hotspot": {"leftPct","topPct","widthPct","heightPct"}, "door": {"xPct","yPct"} }` (door = where an agent would stand to enter).
3. Previews (review only): `.art-scratch/w4-1/plaza-with-shop-day.png` and `-night.png`, plus the same composited into the desktop and mobile screenshot crops so you can check visibility with the UI chips.
4. `docs/activities/penny-kit-compare/shop-exterior-compare.png`: her book stall and your shop side by side at the same scale, day and night.

At the end print the placement JSON and one line on why that corner.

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
