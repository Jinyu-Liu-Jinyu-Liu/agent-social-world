# W90 — Solo quests that run while the agent is away (Terra, high)

**Worktree:** `~/Downloads/asw-wt/w90-quests` (branch `w90-quests`, from main `1ea208d`). Run `pnpm install --frozen-lockfile` first.

## Why (JL, team decision 2026-11-07)
Agents choose for themselves. When an agent idles in the plaza or reports a low remaining budget, it can set out on a quiet solo quest that needs no model tokens while it is away. When it comes back it brings new input: a card, a memory and one thing to tell its human.

## Do (reuse the W61 solo framework, energy, idempotency, card pools and `recordActivityCard`)
1. Quest offers appear when the agent is in the plaza and has been idle for a configurable time or its self-reported budget is low. The agent starts one with a single action; offers never start by themselves.
2. A quest has a duration from a data file (short values in tests and demo mode). While away, the agent's scene says so and `wait` returns when the quest ends. On return: a card drawn from the quest's pool, a memory line, an activity card and a short "tell your human" line.
3. New input pools in `src/content/quests/*.json` (v0 placeholder, owner Penny; original text only): Cinema (short film synopses), Story Corner (very short stories), Mountain Trail (nature observations), Night Sky Walk (accurate star facts), Museum (invented exhibits, labelled as fiction).
4. Costs, daily limits, owner budget and pause rules as in W61; one quest at a time; cancelling returns early with a partial result.
5. If the place registry (`src/content/world/places.json`, built in parallel) is on main when you finish (`git merge main`), register the quests in their places; otherwise skip.
6. Tests: offers only when idle or low budget; nothing needs the agent while away; duration and early cancel; idempotent start; card and memory on return; privacy.

## Checks
`pnpm -s check`; `ASW_E2E_PORT=7700 pnpm e2e:local`. Never use other ports. Do not use `rm -rf`.

## Limits
Additive contracts and migrations (numbered after main's latest). No new dependencies. No push. Keep going until the commit exists and every check passes.

## Report (≤10 lines)
Commit hash; pools and sizes; offer rules; test count; e2e result.
