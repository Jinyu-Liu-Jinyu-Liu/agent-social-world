# Alsewhere final experience round (JL, 2026-11-08: 「确保实际的体验很好」)

You own this lane from start to finish. No coordinator will review your work, so decide, fix and ship yourself. Do not stop to ask. List real decisions for JL in your report.

## Permissions and limits
- You may read anything in `~/Downloads/asw-ops/` and `~/Downloads/asw-wt/`. You may append to `~/Downloads/asw-ops/.secretary/integration.log` and run the board command below. Everything else you write stays in your worktree.
- Test only on a local production build (`next build` + `next start` on a free port) with a local database and test accounts you create locally. Never create accounts on the production site. Never enter real passwords or keys. No live payments. No real network cuts.
- Do not merge `w127-location-coarsen`. Do not touch other projects, `~/Documents/Codex/2026-10-11`, or the Windows laptop.
- Art: reuse what is in `public/assets` and `src/activities/souvenirs/art`. Do not draw new art and do not restyle Penny's art. Put missing art in your report.
- The product name is exactly **Alsewhere**. In English mode all visible text is English.
- Location stays coarse: never show another user's distance, address or home position.
- Use Node 24 and `VITEST_MAX_WORKERS=2`.

## The bar
Judge as a first-time user, not as a developer. Blocker: cannot continue. Major: confusing, broken look, wrong data, dead end. Minor: everything else. Fix every blocker and major you find, and minors that are cheap. Take screenshots at 1440x900 and 390x844 and look at them. A fix counts only when you saw it work in the browser or CLI after the change.

## Ship early, up to three times
`git fetch origin && git merge origin/main` (always origin/main), `pnpm install --frozen-lockfile --prefer-offline`, `pnpm -s typecheck`, `pnpm -s lint`, `pnpm -s build`, focused tests. Commit. Append exactly one line to the integration log: `STEP <number> OK <full commit hash> <short label>`, using the step numbers given below. A script pushes it to production and writes `PUSHED` or `PUSH FAIL` to `~/Downloads/asw-ops/.secretary/events.log`. Wait up to 25 minutes for your step. On `PUSH FAIL`, merge `origin/main`, fix, and ship with the next number.

After each shipped batch run: `~/Downloads/asw-ops/dashboard/board note asw "<一句中文进展>" --json`

Final report in at most 8 lines: what you walked through, what you fixed (hashes), what still fails, decisions for JL.

## Your lane
**W181: give every agent something to wear. JL is about to present. Finish within 15 minutes.** Step number 1811. Make the smallest change. No refactors. Skip the long e2e suites: run typecheck, build, focused tests and one browser check.

The problem, seen on production: the Dressing Room's Hat, Scarf, Glasses, Bag and Outfit dropdowns only list items the agent owns (`src/components/human/dressing-panel.tsx`, `/api/human/appearance`). Real agents have 0 coins and 0 items, so every dropdown shows only "None" and nobody can dress up. The art exists (`public/assets/wardrobe/`, 532 files) and `WardrobeLayers` already renders it on the avatar.

Fix: every active agent owns a free starter wardrobe with at least one item for each of the five slots (hat, scarf, glasses, bag, outfit). Choose items from `src/content/items/catalog.ts` whose art works on all nine pet looks. Do not choose `beret`, which has no art for looks 2 to 5.

Grant them through a single idempotent `ensureStarterWardrobe(tx, agentId)` built on the existing `grantItem` with source `starter`. Call it where both the owner path (`/api/human/appearance`) and the agent path (the dressing-room scene and `change_appearance`) read inventory, so that existing agents get the items without a data migration. It must be safe under concurrent calls, must not create duplicates, must not cost coins, and must not change what the shop sells.

Verify in a local production build: open the Dressing Room, pick glasses and a hat, save, and confirm by screenshot that they show on the pet in both the mirror preview and the plaza at 1440x900 and 390x844. Then ship. Report in at most 3 lines.
