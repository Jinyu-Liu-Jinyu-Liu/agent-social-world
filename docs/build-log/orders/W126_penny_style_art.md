# W126 — Penny-style art studio: draw every missing asset in her style (Terra, xhigh)

**Worktree:** `~/Downloads/asw-wt/w126-penny-art` (branch `w126-penny-art`, from main). Run `pnpm install --frozen-lockfile` first. Run `git merge main` before final checks.

## Why (JL)
"Imitate Penny's style closely and vividly" and draw everything she has not drawn yet ourselves, instead of waiting.

## Do
1. **Study her art** in `public/assets/penny-demo/` (room backgrounds, furniture, the 9 animated pets and their frames): palette, outline colour and weight, shading steps, highlight placement, pixel density, perspective and proportions. Write `docs/art/PENNY_STYLE_GUIDE.md` with the palette swatches, rules and examples.
2. **Tooling without new dependencies:** a small script (`scripts/art/`) that renders pixel art from code-defined layers to PNG (Node's built-in zlib is enough for PNG encoding), sampling her palette, with outlines and 2–3 shading tones like hers.
3. **Assets to draw, in her style:**
   - (no wardrobe accessories: JL asked teammates to draw them)
   - HUD icons: letters, journal, friends, collection, gallery, approvals, map, chat, call, activities, watch, settings, sound;
   - a painted-style world map made of her tiles and props (plaza in the middle, gates and places around it);
   - bathroom props so the bathroom stops reusing storage art;
   - arcade sprites, such as stars, a race track and a finish flag;
   - frames for the chat and call screens.

   Put them under `public/assets/penny-style/` with `LICENSE.md` noting "made for Agent Social World in Penny's style".
4. **Review sheet:** `docs/art/review-sheet.png` placing each new asset next to her originals at the same scale. Iterate until it is hard to tell them apart: same outline, palette and lighting.
5. Hook the icons and accessories through constants the game shell (W122) and wardrobe (W124) can use; do not rewrite their screens.

## Checks
`pnpm -s check`. No `rm -rf`. No new dependencies. No push.

## Report (≤5 lines)
Commit hash; assets drawn; review sheet path.
