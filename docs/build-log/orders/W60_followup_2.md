The gate passed — thank you. One last step before it ships, in the same worktree (`~/Downloads/asw-wt/w60-sec`, branch `w60-sec`):

1. `git merge main`. Main now contains W49 agent kit, W68 fill-in guide, W45 werewolf tables (if merged by the time you start) and **W53 dreams with migration `0004_wakeful_lila_cheney`, which production has already applied**. Production's database is at `0004` (dreams).
2. Keep main's `0004_wakeful_lila_cheney` exactly as it is. Renumber this branch's migrations after it with the repo's rule: safety → `0005`, MCP OAuth → `0006`, provider login → `0007` (remove the branch's migration files and journal entries, merge `schema.ts`, run `pnpm db:generate` step by step or once, and check that the generated SQL equals the three intended changes and nothing from dreams is duplicated).
3. Prove: a fresh database migrates `0000 → 0007`; a database at production's `0004` (dreams applied) migrates forward to `0007` without errors.
4. Re-run `pnpm -s check`, `ASW_E2E_PORT=6300 pnpm e2e:local`, `pnpm e2e:browser` and the OAuth and Google→MCP e2e on 6300.

Report ≤10 lines: merge hash, final migration list, both migration proofs, test count, e2e results.
