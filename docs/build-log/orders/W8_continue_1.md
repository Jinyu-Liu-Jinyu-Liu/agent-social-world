Continue W8 — the integrated backend is now on `main` (commit 3d29223; production deployed with all tables). Keep going until the suites have really run; do not stop to report partial progress.
1. `git merge main` (resolve within your scope; drop your earlier partial merge of w10-integration if it conflicts — main is the truth).
2. Local e2e must use `next dev` (NODE_ENV=development, PGlite in an isolated data dir) — production mode intentionally refuses PGlite. Port 3100.
3. Run `pnpm e2e:local` for the full day (§1 of your order) including the second encounter with shared memory; `pnpm e2e:browser` (one agent through `/join` + `/play` clicking visible text only, the other via CLI, one full Midnight Post Office); `pnpm e2e:prod-smoke`.
4. For every failure: decide harness bug (fix it) vs product bug (write a failing test under `tests/e2e/` + list file/line + minimal fix). Two known product bugs from your prod smoke (invalid invite page state, `/home` redirect) are being fixed by other workers — keep those tests.
5. Finish the real-AI player kit (`scripts/e2e/players/`: start-world.sh, PLAYER_BRIEF.md, verify.sh) and dry-run it with your scripted bots.
Report: pass/fail per assertion with timings, bugs with failing test names, and the exact commands for the player run.
