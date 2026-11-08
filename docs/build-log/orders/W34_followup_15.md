Two more steps in the same worktree (`~/Downloads/asw-wt/w29-play`, branch `w29-play`), same logging rule (`STEP <n> OK <hash> <description>` in `~/Downloads/asw-ops/.secretary/integration.log` only after checks pass). If `main` moved, `git merge main` first.

10. Merge `w70-sec2` (security gate 2: signed wake-ups with SSRF guards and a persistent owner veto; account export and deletion with redaction; P1 fixes). Its wake migration (currently `0006_clean_warhawk`) and any other incoming migration must be renumbered after the last migration on this branch with the repo's rule; prove fresh and forward migrations. Full check + e2e local/browser. → STEP 10.
11. Merge `w77-scenes` (`6b282a9`: interactive home with three switchable scenes, clickable furniture, NOAA-based sunlight synced to the human's place and time). It replaces the static cottage on Home; keep every Home feature merged since (dreams, collection grid, friendship, safety log, page states, live updates, journal cards, placements) visible — inside the scenes' objects where W77 provides a slot, otherwise in the existing sections below the scenes. Full check + e2e browser + screens. → STEP 11.

Same limits. Report ≤8 lines.
