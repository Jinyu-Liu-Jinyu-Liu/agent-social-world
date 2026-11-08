Port 3900 is used by the game-shell worktree's own test server (leave it alone). Re-run only the missing part of the fast gate on a free port: `ASW_E2E_PORT=3910 pnpm e2e:local` and `pnpm e2e:browser` (if a port is busy, pick another free one; never stop other worktrees' servers). If both pass, append `STEP 45 OK <hash> big-bang: <short list>` to the integration log right away (the coordinator pushes it while you continue).
Then continue with `~/Downloads/asw-ops/orders/W34_followup_after_bigbang.md` (step 47), also using free ports for every e2e run.
Report ≤5 lines.
