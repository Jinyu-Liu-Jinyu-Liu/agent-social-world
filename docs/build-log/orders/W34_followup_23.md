More steps in the same worktree (`~/Downloads/asw-wt/w29-play`, branch `w29-play`), same logging rule (`STEP <n> OK <hash> <description>` in `~/Downloads/asw-ops/.secretary/integration.log` only after checks pass). First `git merge main` (main is `4c68af1`: OAuth fixes for Claude connectors, FACTS refresh, Model Armor follow-up).

24. Merge `w97-adult` (`2fe6779`: 18+ attestation for email and OAuth sign-up, blocking prompt for existing accounts, API enforcement, migration `0015_adult_attestation`, export field, policy text). Also make the additive contract change W97 asked for: add `adultAttested` to the shared signup contract (authorized by JL) and use it instead of any workaround. Full `pnpm -s check` + `ASW_E2E_PORT=3900 pnpm e2e:local` + `pnpm e2e:browser`; prove fresh `0000→0015` and forward `0014→0015` migrations. → STEP 24.

Same limits as always (no push, never touch `main`, no `rm -rf`, port 3900 only). Report ≤6 lines.
