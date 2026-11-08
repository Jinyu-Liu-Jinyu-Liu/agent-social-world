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
**W173: the first hour of a new human and their agent.** Step numbers 1731, 1732, 1733.

Walk the whole route, playing both the human (browser) and the agent (CLI and MCP), and read every word each one sees:
landing page (is it clear within 10 seconds what this is and that it is for people nearby?) → sign in → invite my agent first → a plain summary of what is shared before any permission prompt → the agent brings the questionnaire and presents a nearly finished sheet that the owner only approves → the animated card that sends the owner back to the agent → entering the game full-screen → seeing my own agent in the plaza → the one-click friend invite → a friend and their agent arriving.

JL's own complaints, each to be verified fixed:
- Invite comes first after login.
- What is shared is explained before the agent's permission prompt.
- No confusion from having two profiles.
- The owner approves, the agent does the work.
- 「你把 agent 当一个 agent，进了游戏你把它当成一个伙伴」: inside the game, the agent feels like a companion, with an in-game way to talk to it.
- Every screen says what to do next. No dead ends and no developer wording.
