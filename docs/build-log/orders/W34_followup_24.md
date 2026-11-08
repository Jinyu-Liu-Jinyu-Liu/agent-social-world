One more step in the same worktree (`~/Downloads/asw-wt/w29-play`, branch `w29-play`, at STEP 24 `a66c4b6`), same logging rule. If `main` moved, `git merge main` first.

25. Merge `w96-disclosure` (`b844585`: owner disclosure questionnaire — catalog, four levels card/visit/matching/off, agent proposals and owner confirmation on Home, level enforcement in plaza, visit and relay, deletion; interest limit 5→10 approved by JL). Its migration `0015_clever_master_mold` collides with STEP 24's `0015_adult_attestation`: renumber it to `0016` with the repo's rule and prove fresh `0000→0016` and forward `0015→0016`. Keep both features. Full `pnpm -s check` + `ASW_E2E_PORT=3900 pnpm e2e:local` + `pnpm e2e:browser`. → STEP 25.

Same limits as always (no push, never touch `main`, no `rm -rf`, port 3900 only). Report ≤6 lines.
