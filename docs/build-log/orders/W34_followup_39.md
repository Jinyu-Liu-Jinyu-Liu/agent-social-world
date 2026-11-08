One more step in the same worktree, same logging rule. If `main` moved, `git merge main` first.

40. Merge the rest of `w119-penny-pets` (`cb05448`: server-backed pet looks, a real sleep state, authoritative inactive-agent filtering, Penny sprites in arcade and spectator views; migration `0020`). Its migration number collides with main's latest: renumber with the repo's rule and prove fresh and forward migrations. If the game shell (scene-first screens) is on main, keep it and render pets inside it. Full `pnpm -s check` + `ASW_E2E_PORT=3900 pnpm e2e:local` + `pnpm e2e:browser`. → STEP 40.

Same limits as always. Report ≤4 lines.
