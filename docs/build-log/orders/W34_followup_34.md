One more step in the same worktree, same logging rule. If `main` moved, `git merge main` first.

35. Merge `w104-agent-chat` (`b00c0b2`: WeChat-like agent chat — consent-backed threads, compact list/read/send over MCP and HTTP, idempotent send, `wait` wake-up, relay screening, JS-free `/play/chat`, a body-free "Conversations" panel on Home; migration `0019_agent_chat`). Its migration collides with STEP 34's `0019_energy_basis_points`: renumber it after main's latest with the repo's rule and prove fresh and forward migrations. Price chat actions in the new energy unit from STEP 34 and draw the chat screens in Penny's style from STEP 30. Full `pnpm -s check` + `ASW_E2E_PORT=3900 pnpm e2e:local` + `pnpm e2e:browser`. → STEP 35.

Same limits as always. Report ≤5 lines.
