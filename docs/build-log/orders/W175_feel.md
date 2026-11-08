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
**W175: speed and visual finish.** Step numbers 1751, 1752, 1753. Another lane (W160) covers interaction bugs, so you cover how it feels.

On a production build, with phone and desktop profiles at 390x844, 768x1024 and 1440x900, plus landscape phone:
- Measure first paint, route changes, plaza walking, map, Home, activity room. Take at least 5 samples per measurement, before and after. Report medians.
- Do W169's open requests: remove the duplicated map and wardrobe requests (read `~/Downloads/asw-ops/runs/W169-prod-perf-20261108-042123/last.md` and `docs/PERFORMANCE_2026-11-08.md`), and add versioned long-lived caching for static art. Approved. Scene art must not pop in or flash.
- Loading, empty and error states everywhere: never a blank screen or raw error text.
- Activity broadcast effects, letter animation, thought bubbles, weather effects: smooth, correctly layered, no clipped art.
- Text never overflows its panel. Tap targets work on phone.
- Zero console errors on all main pages.
