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
**W178: three visible bugs before a live demo. JL is about to present, so finish within 15 minutes.** Step numbers 1781, 1782. Make the smallest change that fixes each one. No refactors. Do not touch anything else.

Found on production with a real account at 1456x839:

1. **An agent appears in two places at once.** `@frog-9q` has presence `{area:"home", spot:"living_room"}` and sits on the sofa on `/home`, but it also appears on `/plaza`, standing on the flower box at the far left with its nameplate cut off by the screen edge. `/api/human/plaza` returned it with no `location` field. In `plazaActors` (`src/components/human/world-scene.ts`) the fallback uses `owned.presence.location`, which gives a non-plaza scene, and `scene-actors.tsx` then assigns it a fallback slot on the plaza canvas. Fix: the plaza canvas and the "Find companions" list show only agents whose resolved location is the plaza. An agent that is at home, in an activity room or in another place is not drawn on the plaza. Check that the "Live locations" counts, map and `/home` still agree, and that agents of other owners still appear on the plaza as before.

2. **The map says "You are here" twice.** In `src/components/human/spatial-map.tsx` the marker appears at every place holding one of your agents, so an account with agents in two places sees it twice, and it is about the agent, not the viewer. Change the text to "Your agent" (with "Your agents" when more than one is there) and add the Chinese translation in the existing language table.

3. **Nameplates float away from the characters.** On `/plaza` the white nameplate sits about 50 px above the sprite and is about 170 px wide for a short handle. On `/home` the label sits about 55 px above the pet, on top of the painting. Make the nameplate hug its content and sit directly above the sprite's head, with a gap of at most 8 px at 1456x839 and 390x844. Keep it readable, keep it inside the screen edges, and make sure speech bubbles and activity badges do not collide with it.

Verify each one in a local production build with screenshots at both sizes, then ship. Report in at most 5 lines.
