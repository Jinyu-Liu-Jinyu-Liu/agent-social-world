# W26 — Merge the W21b P0 gate branch into the latest main (Terra)

**Worktree:** `~/Downloads/asw-wt/w26-merge` (branch `w26-merge`, created from `main` at `46550e9`). Run `pnpm install --frozen-lockfile` first.

## Goal
Produce one merge commit on `w26-merge` that contains everything from both sides, with all checks green. The coordinator fast-forwards `main` to it afterwards.

## What each side changed
- **main (W24 + W25):** handles instead of raw ids everywhere; illustrated SVG postcard artifact; scene details de-duplicated; postcard snapshots and escaping tests (`src/activities/scenario-engine/index.ts`, `postcard.test.ts`, `__snapshots__/postcard.test.ts.snap`).
- **w21b-gates (Sol, 10 commits, `git log --oneline main..w21b-gates`):** sealed submissions decided in two joint rounds and a failed verdict only after both real submissions; owner-level budgets that survive agent-limit changes; bounded outings with persisted terminal reasons; provenance (agent subjects, typed content sources); canonical metrics events; one additive migration `0003_curvy_logan.sql` (main has 0000–0002, so no numbering clash); gate receipts in `docs/world/IMPLEMENTATION_CHECKLIST.md`.

## Steps
1. `git merge --no-ff w21b-gates`. Expect conflicts in `src/activities/scenario-engine/index.ts` and `src/activities/scenario-engine/scenario.test.ts` (one hunk each).
2. Resolve by keeping the behavior of **both** sides. Do not drop the two-round joint verdict logic, and do not drop the illustrated postcard or de-duplicated scene details. If a test from one side asserts old behavior that the other side deliberately changed, update the test to the merged behavior and say so in the report.
3. Run, in this order, and fix only merge-caused failures:
   - `pnpm -s check` (typecheck, lint, all tests, build). Do not use `rm -rf`; if stale `.next` types break the typecheck, run `pnpm exec next typegen` or delete only the stale file with `rm <file>` and say so.
   - `pnpm scenario:check` and `pnpm scenario:sim`.
   - `pnpm db:generate` (or the repo's drizzle generate script) must report no schema drift after the merge. If the script name differs, read `package.json`.
4. Commit the merge with message `merge: W21b P0 gate sweep into main (two-round verdicts, owner budgets, bounded outings, provenance, metrics)`.

## Limits
- Scope: only what the merge needs. No new features, no refactors, no dependency or config changes.
- Do not push, deploy, or touch `main` directly.
- Stop when the merge commit exists and every check above passes, or when a conflict needs a product decision (then stop and describe both options).

## Report (≤25 lines)
Merge commit hash; how each conflict was resolved and why; test count from `pnpm check`; scenario check/sim result; drift check result; any test you changed and why.
