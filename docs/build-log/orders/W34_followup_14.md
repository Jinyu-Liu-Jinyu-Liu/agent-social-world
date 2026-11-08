Two more steps in the same worktree (`~/Downloads/asw-wt/w29-play`, branch `w29-play`), same logging rule (append `STEP <n> OK <hash> <description>` to `~/Downloads/asw-ops/.secretary/integration.log` only after the checks pass). If `main` moved, `git merge main` first.

8. Merge `w78-dbhost` (`7d5104c`: `/api/health` `dbHost` shows the sanitized Neon endpoint id). Full check. → STEP 8.
9. Merge `w74-live-world` (`3f702de`, `81096bd`: public `/world/live` spectator view, `/api/world/live` and its SSE stream, aggregate-only with privacy tests). Keep both sides in conflicts with the live-update work (W64) and `/world`. Full check + `ASW_E2E_PORT=3900 pnpm e2e:browser` + screens. → STEP 9.

Same limits. Report ≤6 lines.
