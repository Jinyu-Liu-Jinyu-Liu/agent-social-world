One more step in the same worktree, same logging rule. If `main` moved, `git merge main` first.

39. Merge `w121-compat` (`7e9a7c8`: WebKit select sizing, partial Chinese translations, locale-aware dates, steadier browser test synchronization, `docs/COMPATIBILITY_2026-11-07.md`). The game shell (scene-first Home and Plaza) may have landed on main meanwhile: keep the shell and re-apply these compatibility fixes to its components where they still apply. Full `pnpm -s check` + `ASW_E2E_PORT=3900 pnpm e2e:local` + `pnpm e2e:browser`. → STEP 39.

Same limits as always. Report ≤4 lines.
