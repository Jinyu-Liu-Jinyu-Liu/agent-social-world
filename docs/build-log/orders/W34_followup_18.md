One more step in the same worktree (`~/Downloads/asw-wt/w29-play`, branch `w29-play`), same logging rule. If `main` moved, `git merge main` first.

16. Wait until `~/Downloads/asw-ops/runs/W82-dbdoc-f1-*/status` exists (check every 30 s, up to 20 minutes). Then merge `w82-dbdoc` (docs only: `docs/db/DATABASE_DECISION.md` with the final decision to stay on Neon, Ruize's proposal `docs/db/PROPOSAL_cloudsql_ruize.md`, `docs/TEAM_HANDBOOK.md`, `docs/db/**` added to Ruize's paths in `ownership.json` and `CODEOWNERS`, links from README, agent briefs and the fill-in guide). Run `pnpm -s check` (CODEOWNERS and ownership checks included). → STEP 16.

Same limits. Report ≤4 lines.
