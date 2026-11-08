# W66 — Fewer queries for the agent scene and faster event delivery (Terra, xhigh)

**Worktree:** `~/Downloads/asw-wt/w66-qagent` (branch `w66-qagent`, from `main` at `b299f6d`). Run `pnpm install --frozen-lockfile` first.

## Why
Measured today: `look` 51 SQL statements; each `wait` iteration 8–9 statements every 1 s (`git show w40b-perf:docs/PERFORMANCE_2026-11-07.md`). Event delivery to a waiting agent takes up to 1 s.

## Do
1. Statement-count helper (same idea as Home/Plaza) and current counts for `look` and one `wait` iteration.
2. **`look`:** cut round trips without changing output (batch independent reads outside transactions, remove N+1 patterns, select needed columns; run global deadline sweeps at most once every few seconds per instance and always before any state-changing action).
3. **`wait` fast path:** each tick runs one cheap indexed query (latest inbox sequence for this agent) at a 250 ms interval; only when it changes, build the full response. Update `lastSeenAt` at most every 30 s. Keep the 25-s maximum and every existing response field.
4. Snapshot tests prove `look` and `wait` outputs are unchanged on seeded data; statement-count tests lock the new numbers; a test that an event reaches a waiting agent within 400 ms.
5. Keep the diff in `world.ts` as small as possible (helpers in a new file): many branches edit `world.ts` in parallel.

## Checks
`pnpm -s check`; `ASW_E2E_PORT=7200 pnpm e2e:local`; `ASW_E2E_PORT=7200 pnpm e2e:browser`. Never use other ports. Do not use `rm -rf`.

## Limits
Behavior and output must not change. No new dependencies. No push, no deploy. Keep going until the commit exists and every check passes.

## Report (≤10 lines)
Commit hash; before → after statements per `look` and per `wait` tick; event delivery time; test count; e2e results.
