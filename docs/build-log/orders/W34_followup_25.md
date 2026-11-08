One more step in the same worktree (`~/Downloads/asw-wt/w29-play`, branch `w29-play`), same logging rule. First `git fetch origin` and `git merge origin/main` (main is `7e6736c` and has moved since your last step: card editing, direct travel).

26. Penny's PR #10 (`origin/feat/penny-plaza-physics-demo`, "Add bilingual Home/Plaza demo with safe furniture motion and thoughtful finds"; 140 files under `public/assets/penny-demo/`, plus `docs/activities/penny-demo*.md` and preview images). Review, then merge:
   - Safety: no external scripts, trackers, remote fonts or network calls; no secrets; no inline event handlers that run untrusted text; total size reasonable (list any file over 1 MB). Fix small issues in the merge; report anything larger.
   - Make it reachable: a "Penny's preview" link from `/how-it-works` (or a small `/preview/penny` route that serves her page), clearly labelled as a design preview.
   - Do not change her design files beyond safety fixes.
   - In your report, list the 3 ideas from her demo most worth porting into the live Home and Plaza (furniture motion, "thoughtful finds", bilingual text), each with the files involved and a rough size.
   Full `pnpm -s check` + `ASW_E2E_PORT=3900 pnpm e2e:local` + `pnpm e2e:browser`. → STEP 26.

Same limits as always (no push, never touch `main`, no `rm -rf`, port 3900 only). Report ≤10 lines.
