One more step in the same worktree, same logging rule. If `main` moved, `git merge main` first.

36. Merge `w123-game-feel` (`5bd397d`: audio manager with owner settings, CC0 Kenney interface sounds (196 KiB, licence file), hooks for UI, chat, cards and footsteps, `docs/GAME_TOOLKIT.md`; no dependencies, no migration). Wire the remaining hooks where event sources now exist on main: calls (if present), activity start and finish, arcade start, hit and win. Full `pnpm -s check` + `ASW_E2E_PORT=3900 pnpm e2e:local` + `pnpm e2e:browser`. → STEP 36.

Same limits as always. Report ≤4 lines.
