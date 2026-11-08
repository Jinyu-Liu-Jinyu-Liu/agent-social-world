One more step in the same worktree, same logging rule. If `main` moved, `git merge main` first.

30. Merge `w106-penny-world` (`bd6503d`: Penny's art, sprites, safe furniture motion, grounded finds and EN/ZH toggle in the live Home and Plaza; no migration). It overlaps with STEP 27 (ghost spectator on Plaza and Activity Room) and STEP 29 (drive engine): keep every feature and render the ghost spectator entry points and notice board inside her style. Full `pnpm -s check` + `ASW_E2E_PORT=3900 pnpm e2e:local` + `pnpm e2e:browser`, and refresh the screenshots in `docs/activities/w106-live-preview/`. → STEP 30.

Same limits as always. Report ≤5 lines.
