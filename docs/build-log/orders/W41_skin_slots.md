# W41 — Skin slots: Penny drops art files in, the UI uses them at once (Terra)

**Worktree:** `~/Downloads/asw-wt/w41-skin` (branch `w41-skin`, from `main` at `106a85a`). Run `pnpm install --frozen-lockfile` first.

## Why
Penny owns the visual skin (`public/assets/**` in `ownership.json`). Today every picture is inline SVG inside components (`src/components/human/cottage.tsx`, `plaza.tsx`, avatars, the postcard art in `src/activities/scenario-engine/index.ts`). There is no `public/assets` folder and no component reads one. When Penny hands over art this afternoon, it must go live the same hour without code changes.

## Do
1. **Slot manifest:** `public/assets/skin.json` (Penny owns it) lists named slots with a file path, or `null` for "use the built-in drawing". Slots: one avatar per species (frog, fox, cat, dog, dinosaur, rabbit, penguin, turtle, bear, owl), cottage background and each room (living room, kitchen, bathroom), plaza background, plaza decorations (fountain, tree, bench), postcard illustration per Midnight Post Office destination (Old Station, Glass Greenhouse, Rooftop Cinema), postcard stamp, letter paper. Validate the manifest with Zod at build time (`pnpm check` fails with a clear message on a bad path, a missing file, a file over 300 KB, or a type other than SVG, PNG or WebP).
2. **Components prefer the slot, fall back to today's drawing.** With an empty manifest the UI must look exactly as it does now (screenshots unchanged). Render slot images with `<img>` or `next/image` from `/assets/...`; never inline Penny's SVG markup into the page.
3. **Postcards:** the approved postcard SVG and its version hash must not change when a skin changes (approval semantics). If the postcard illustration slot is set, apply it only to the human-side display (Home collectible), not to the hashed artifact; say exactly how you did it.
4. **Gallery page** `/skin` (human-visible, no login needed, no user data): every slot with its name, current file or "built-in", and the rendered result at desktop and phone sizes, so Penny can check her art in one place.
5. **Docs:** `docs/activities/SKIN_SLOTS.md` in plain English (and one Chinese line per section): slot names, sizes, formats, how to add a file, how to preview locally with `pnpm dev` and `/skin`, and what happens on a bad file.
6. **Tests:** manifest validation; fallback with an empty manifest; a slot file is used when set; the hashed postcard is unchanged by skins.

## Checks
`pnpm -s check`; `ASW_E2E_PORT=4400 pnpm e2e:browser`; `ASW_E2E_PORT=4400 pnpm e2e:screens` and confirm the screenshots are unchanged with the empty manifest. Never use ports other than 4400. Do not use `rm -rf`.

## Limits
No new dependencies, no config changes. Do not draw new art. No push, no deploy. Stop when the commit exists and the checks pass.

## Report (≤15 lines)
Commit hash; slot list; how a new file goes live; screenshot comparison result; test count.
