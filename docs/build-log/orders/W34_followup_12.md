Next merges in the same worktree (`~/Downloads/asw-wt/w29-play`, branch `w29-play`). First `git merge --ff-only main` if main moved.

1. Merge `w52b-polish` (`67a0f6e` mobile spacing, 44 px targets, focus indicators, reduced motion, card consistency; `26a7942` evidence). Styling and markup only; it was built on an older main, so in conflicts keep every feature added since (dreams, collection grid, friendship, safety log, page states, live updates, tables, cards) and re-apply the polish classes to them where it is obviously the same component pattern.
2. Merge `w73-staging` when its branch has a commit (preview origin rules in `publicOrigin()`, `docs/STAGING.md`); if it has no commit yet, skip it and say so.

Run `pnpm -s check`, `ASW_E2E_PORT=3900 pnpm e2e:browser`, `pnpm e2e:screens` (port 3900). Fix only merge-caused failures. Same limits. Report ≤8 lines: merge hashes, conflicts, test count, e2e results.
