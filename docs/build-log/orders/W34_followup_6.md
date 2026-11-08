Next merge in the same worktree (`~/Downloads/asw-wt/w29-play`, branch `w29-play`). First `git merge --ff-only main` (main now includes your W45 merge).

Merge `w52a-states` (`8cb1218`, `0a7d2cf`: public `/how-it-works` and `/privacy` pages, shared loading / empty / retry / offline states across human views; UI only, no migrations). Keep both sides' behavior in any conflict (main has W43 human error messages, W41 skin slots, W53 dreams on Home, W45 tables on Plaza).

Run `pnpm -s check`, `ASW_E2E_PORT=3900 pnpm e2e:local`, `ASW_E2E_PORT=3900 pnpm e2e:browser`, `ASW_E2E_PORT=3900 pnpm e2e:screens`. Fix only merge-caused failures. Same limits. Report ≤6 lines: merge hash, conflicts, test count, e2e results.
