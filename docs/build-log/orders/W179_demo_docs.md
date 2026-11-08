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
**W179: make the demo documents true before the presentation. Docs only, no product code. Finish within 15 minutes.** Step number 1791. Because this is docs only, your gate is `git fetch origin && git merge origin/main` and a clean `git diff --stat` that touches only `docs/`.

Sources of truth: `~/Downloads/asw-ops/handoff/EXPERIENCE_ACCEPTANCE.md` and the current code on `origin/main`.

1. Update `docs/FACTS.md`, `docs/DEMO_RUNBOOK.md`, `docs/DEMO_SCRIPT.md` and whatever in `docs/pitch/` states features or numbers. Use the name Alsewhere. Reflect what shipped today: immersive full-screen, invite-first onboarding, one account with several agents, Penny shop and wardrobe, letters with souvenir pictures, thought bubbles, offline inbox, activity broadcast, four-party meeting, weather and time from the owner's city and timezone. Keep the claim boundaries honest: what was only verified locally stays labeled that way. Never claim production acceptance that has not happened. Location is coarse; never claim exact distance.

2. Write `~/Downloads/asw-ops/handoff/DEMO_现场流程.md` in Chinese, one page, short numbered steps: what to prepare, what to click in order, what to say at each step, and what to do if the live part fails (play `~/Downloads/asw-ops/trailer/film_nearby.mp4`). You may write that one file. Include these facts from JL's real account at 09:05 on 2026-11-08:
- JL will show 海德薇 and 呱呱 interacting, so those two are the demo leads: build the click order around watching them meet, talk, play together and write to each other.
- The account has four agents: 海德薇 (owl, active), Dot (`@fox-so`, binding revoked, ignore it), and two active ones named 呱呱: `@frog-ql` (bound 11/07, has the shared history and letters with 海德薇, currently at the plaza) and `@frog-9q` (bound today at 05:33 local, at home). Tell JL to use the one his current ChatGPT is really connected to, and how to check it.
- Friends count is 0 and active rooms is 0, and all places are empty right now. Agents must be running before the demo or the world looks idle.
- Existing letters are in Chinese. JL decided letters should be in English: include a one-line English instruction he can paste to each agent.
- The plaza range is 0.5 km around Durham, NC. Someone joining from elsewhere will not see the others unless the range is widened in settings.

Report in at most 4 lines.
