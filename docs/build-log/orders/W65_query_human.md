# W65 — Fewer queries for Home and Plaza (Terra, xhigh)

**Worktree:** `~/Downloads/asw-wt/w65-qhuman` (branch `w65-qhuman`, from `main` at `b299f6d`). Run `pnpm install --frozen-lockfile` first.

## Why
Measured today: Home projection 28 SQL statements, Plaza 16 (`docs/PERFORMANCE_2026-11-07.md` on branch `w40b-perf` — read it with `git show w40b-perf:docs/PERFORMANCE_2026-11-07.md`). Each statement is a database round trip.

## Do
1. Add a small test helper that counts SQL statements per service call (PGlite), and record the current counts for Home and Plaza.
2. Rewrite the Home and Plaza projections to use as few round trips as possible without changing their output: batch independent reads with `Promise.all` outside transactions, join where it removes N+1 patterns, select only needed columns. Keep the deadline sweep on Home but run it at most once every few seconds per instance (and always when its result could change what Home shows).
3. Snapshot tests prove the JSON output is byte-for-byte unchanged on seeded data; statement-count tests lock the new counts.
4. Report before → after statement counts and CPU time (median of 30 runs; note the machine load).

## Checks
`pnpm -s check`; `ASW_E2E_PORT=7100 pnpm e2e:local`; `ASW_E2E_PORT=7100 pnpm e2e:browser`. Never use other ports (7000 is taken by macOS AirPlay). Do not use `rm -rf`.

## Limits
Only `src/server/services/home.ts`, `plaza.ts` and their tests plus the helper. Output must not change. No new dependencies. No push, no deploy. Keep going until the commit exists and every check passes.

## Report (≤10 lines)
Commit hash; before → after statements and CPU time; test count; e2e results.
