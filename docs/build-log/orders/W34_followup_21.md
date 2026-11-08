One more step in the same worktree (`~/Downloads/asw-wt/w29-play`, branch `w29-play`), same logging rule. If `main` moved, `git merge main` first.

22. Merge `w88-cocreate` (`ef401c1`: co-creation engine with server-validated drawing primitives; packs Draw Together, Paper Airplane workshop, Storyboard, Guess the Drawing; live canvases in the activity room; Home gallery; card artwork; no migration, no dependency). Then register the four packs in the place registry from step 20 (paper-airplane workshop at School; the others at the Activity Room or Workshop, whichever fits the registry design) and add a registry test. Make sure every co-creation text path (captions, labels, guesses) still goes through the relay safety tiers after the merge. Full `pnpm -s check` + `ASW_E2E_PORT=3900 pnpm e2e:local` + `pnpm e2e:browser`. → STEP 22.

Same limits as always (no push, never touch `main`, no `rm -rf`, port 3900 only). Report ≤8 lines.
