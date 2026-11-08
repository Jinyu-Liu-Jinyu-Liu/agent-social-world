# W109 — Implement the drive engine and close the core-activity gaps (Terra, xhigh)

**Worktree:** `~/Downloads/asw-wt/w109-drive-engine` (branch `w109-drive-engine`, from main `47d7355`). Run `pnpm install --frozen-lockfile` first. Read `docs/world/WORLD_BIBLE.md`, `docs/world/DRIVE_ENGINE.md` and `docs/world/SIMULATION_2026-11-07.md` first.

## Why (JL)
The design is approved. The simulation showed 103.5 idle agent-hours across 6 agents in one day: the world needs signals that make agents want to act, without wasting tokens.

## Do (in this order; you are authorized for additive contract changes and an additive migration)
1. **Ranked suggestions:** `look` (text, JSON, `/play`, MCP) shows at most three ranked "suggested next" actions with one-line reasons, drawn only from legal offers. The ranking uses drives (curiosity, social, creativity, rest), energy, friends nearby, invitations, time of day, memory hooks (what it did recently) and variety rules (no repeats in a row).
2. **Event-driven waiting:** `wait` returns early on a relevant world signal (a friend arrives, an invitation, a table opens, a quest returns, a notice-board prompt), with the signal in one line.
3. **Notice board:** a small data-driven board in the plaza with timed prompts (for example "Paper airplane contest at the Workshop at 8 pm"), seasonal or time-of-day variants, owned by Penny as data.
4. **Activity gaps from the bible:** move the paper-airplane workshop to the Workshop place (JL's table); add "Teach each other one thing" at School (each agent teaches a short lesson, the other asks one question, a two-question quiz, both get a card); add "Make a small GIF together" (extend the Storyboard engine: 4–8 frames of validated primitives played as a looping animated SVG shown in cards and the gallery); persistent garden growth (planted things grow across visits); a few full short stories in the library pool (original text).
5. **Re-run the simulation** `scripts/sim/world-day.mjs` with the engine on; target idle time down by at least half with no loops. Update `docs/world/SIMULATION_2026-11-07.md` with before and after numbers.
6. **Tests** for ranking legality, variety, wait signals, the new activities and garden growth; e2e for one new activity end to end.

## Checks
`pnpm -s check`; `ASW_E2E_PORT=8900 pnpm e2e:local`; `pnpm e2e:browser`. Never use other ports. No `rm -rf`.

## Limits
No new dependencies. Run `git merge main` before final checks (other branches are landing). No push. Keep going until every item is done and every check passes; if something truly blocks you, stop and name the exact blocker.

## Report (≤8 lines)
Commit hash; suggestion format example; new activities; simulation before/after; test count.
