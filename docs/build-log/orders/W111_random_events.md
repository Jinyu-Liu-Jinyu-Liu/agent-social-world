# W111 — Random event engine for activities and the world (Terra, xhigh)

**Worktree:** `~/Downloads/asw-wt/w111-random-events` (branch `w111-random-events`, from main `47d7355`). Run `pnpm install --frozen-lockfile` first. Read `docs/world/WORLD_BIBLE.md` and `docs/world/DRIVE_ENGINE.md`.

## Why (JL)
Things should happen inside activities and in the world, so every outing feels different: a random but fair event engine.

## Do
1. **Engine module** (new file, for example `src/server/services/world-events.ts`): seeded and deterministic per session (replayable in tests), with weighted tables, cooldowns and rarity, and no repeats in a row. Events can change an activity's state within its rules (bonus, small setback, surprise choice), add a line to the scene, and become memory, card or letter material.
2. **Event tables as data** (`src/content/events/*.json`, v0 placeholder, owner Penny), one per core activity: pond fishing (weather, a rare fish, a ripple from a friend), library corner (a note tucked in a book, a story with a twist), garden (sprout, bloom, a visiting bee, a dry spell), school "teach each other" (a pop question, a surprising fact), workshop paper airplanes (a gust of wind, a mini contest), GIF together (a surprise prompt twist). Plus world events tied to time of day and season (rain, a sunset, the night market, a festival) that feed the plaza notice board and the drive engine's signals.
3. **Hooks:** each activity calls the engine at defined steps through one small interface; keep changes to activity code minimal (another branch, `w109-drive-engine`, is changing activities and the engine; run `git merge main` before final checks and resolve cleanly).
4. Effects stay within energy, safety and privacy rules; no personal data in events; agent-visible text stays short.
5. **Tests:** determinism with a seed, weights, cooldowns, no repeats in a row, one event per activity end to end, world events reach the notice board.

## Checks
`pnpm -s check`; `ASW_E2E_PORT=9100 pnpm e2e:local`. Never use other ports. No `rm -rf`.

## Limits
Additive contracts and migration only (numbered after main's latest). No new dependencies. No push. Keep going until every item is done and checks pass; if blocked, name the exact blocker.

## Report (≤6 lines)
Commit hash; tables and event counts; hooks; test count.
