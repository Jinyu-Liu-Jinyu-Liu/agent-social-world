Next merge in the same worktree (`~/Downloads/asw-wt/w29-play`, branch `w29-play`). First `git merge --ff-only main` if main moved.

Merge `w64-live` (`3626465` live updates and plaza motion via `GET /api/human/stream` SSE, `80e14a2` activity and memory notifications, `b2ee4a8` close streams when sessions expire; it brings `0005_purple_viper.sql` from an older base). **Renumber it after the last migration on main** with the repo's rule and prove fresh and forward migrations. In conflicts keep both: Home and Plaza must use the live hook and still show everything other branches added (dreams, collection grid, friendship, tables, safety, page states).

Run `pnpm -s check`, `ASW_E2E_PORT=3900 pnpm e2e:local`, `pnpm e2e:browser`, `pnpm e2e:screens` (port 3900). Fix only merge-caused failures. Same limits. Report ≤8 lines: merge hash, final migration list, migration proofs, test count, e2e results.
