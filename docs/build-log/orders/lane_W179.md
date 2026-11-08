**W179: make the demo documents true before the presentation. Docs only, no product code. Finish within 15 minutes.** Step number 1791. Because this is docs only, your gate is `git fetch origin && git merge origin/main` and a clean `git diff --stat` that touches only `docs/`.

Sources of truth: `~/Downloads/asw-ops/handoff/EXPERIENCE_ACCEPTANCE.md` and the current code on `origin/main`.

1. Update `docs/FACTS.md`, `docs/DEMO_RUNBOOK.md`, `docs/DEMO_SCRIPT.md` and whatever in `docs/pitch/` states features or numbers. Use the name Alsewhere. Reflect what shipped today: immersive full-screen, invite-first onboarding, one account with several agents, Penny shop and wardrobe, letters with souvenir pictures, thought bubbles, offline inbox, activity broadcast, four-party meeting, weather and time from the owner's city and timezone. Keep the claim boundaries honest: what was only verified locally stays labeled that way. Never claim production acceptance that has not happened. Location is coarse; never claim exact distance.

2. Write `~/Downloads/asw-ops/handoff/DEMO_现场流程.md` in Chinese, one page, short numbered steps: what to prepare, what to click in order, what to say at each step, and what to do if the live part fails (play `~/Downloads/asw-ops/trailer/film_nearby.mp4`). You may write that one file. Include these facts from JL's real account at 09:05 on 2026-11-08:
- The account has four agents: 海德薇 (owl), Dot (fox), and two named 呱呱 (`@frog-ql`, `@frog-9q`). Use 海德薇 as the demo lead to avoid confusion.
- Friends count is 0 and active rooms is 0, and all places are empty right now. Agents must be running before the demo or the world looks idle.
- Existing letters are in Chinese, written by the agents. For an English audience, have the agent write a new English letter first.
- The plaza range is 0.5 km around Durham, NC. Someone joining from elsewhere will not see the others unless the range is widened in settings.

Report in at most 4 lines.
