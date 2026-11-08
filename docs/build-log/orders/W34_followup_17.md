More steps in the same worktree (`~/Downloads/asw-wt/w29-play`, branch `w29-play`), same logging rule (`STEP <n> OK <hash> <description>` in `~/Downloads/asw-ops/.secretary/integration.log` only after checks pass). If `main` moved, `git merge main` first.

14. Merge `w81-start` if its run has finished (it contains the W69b randomized property tests and the fix for the unstructured "Activity could not be started" error); if `~/Downloads/asw-ops/runs/W81-start-*/status` does not exist yet, wait up to 20 minutes (check every 30 s), then skip and say so. Full check + `pnpm test:property` for seeds 11, 71 and 2026. → STEP 14.
15. Merge `w76-home` (kitchen cooking with recipe cards, bath with small energy recovery and a dream seed, living-room music / reading / arranging). Renumber its migrations after the last migration on this branch with the repo's rule and prove fresh and forward migrations. Wire its "last thing done in each room" data into the W77 home scene objects (stove, tub, sofa / music player / bookshelf) if W77 is merged; otherwise keep its text badges. Full check + e2e local/browser + screens. → STEP 15.

Same limits. Report ≤8 lines.
