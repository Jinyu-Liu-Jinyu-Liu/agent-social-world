# W39 — Refresh the teammates' task cards for today (Terra)

**Worktree:** `~/Downloads/asw-wt/w39-tasks` (branch `w39-tasks`, from `main` at `7785be8`). Docs only; no code, no server.

## Why
Ruize, Penny and Dongju start work this morning from `docs/tasks/ruize.md`, `docs/tasks/penny.md` and `docs/tasks/dongju.md`. These were written before tonight's changes. Each card must match the code on `main` today.

## Read first
`AGENTS.md`, `ownership.json`, `CODEOWNERS`, `docs/FACTS.md`, `docs/DEMO_RUNBOOK.md`, `docs/DEMO_READINESS_2026-11-07.md`, `docs/activities/SCENARIO_AUTHORING.md`, `docs/activities/UI_NOTES.md`, `docs/world/IMPLEMENTATION_CHECKLIST.md`, and the three task cards.

## Update each card (English, short, concrete)
- What already works today (with file paths), so nobody rebuilds it: for Penny the scenario engine (`defineScenario`, `pnpm scenario:check`, `pnpm scenario:sim`), the four disabled scenarios waiting for her content review, the human pages and the public-card editor on Home, the postcard SVG; for Ruize the relay safety tiers and where rules live, the data schema and migrations process (contracts and migrations stay JL-owned; propose changes in a PR); for Dongju `docs/FACTS.md` with its "can claim / must not claim" lists, the 15:00 hand-off, 16:00 freeze, 17:00 submission.
- Their first three tasks for today, each with files they own (from `ownership.json`), the acceptance check (`pnpm check`, `pnpm scenario:check`, a screenshot via `pnpm e2e:screens`, or a doc review), and who reviews (JL).
- How to work: branch `feat/<owner>-<topic>`, small PRs, CI must pass, Vercel does not build their PRs (Hobby limit), JL's side merges.
- What not to touch (contracts, migrations, CI, lockfile) and how to ask for it.

## Limits
Only `docs/tasks/*.md`. Do not invent features or numbers; every claim must point to a file. No push. Stop when the commit exists.

## Report (≤10 lines)
Commit hash; the first task on each card.
