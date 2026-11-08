# W0f — tiny additive contract patch (fast; finish before stopping)
Repo `~/Downloads/agent-social-world`, branch `main`. Scope: `src/contracts/**` (+ fixtures/tests), `docs/PROTOCOL.md`. Additive only.
1. `ActionResult` (ok and stale variants): `energyCharged: number` (0 when nothing was charged) and `energyAfter?: Energy`.
2. Human Home: `friends[].sharedMemories?: SharedMemory[]` (≤3, mutually accepted) and `letters[].feedback?` / `collectibles[].feedback?` = latest owner feedback kind or null.
3. Energy settings request: accept `limit` (keep `max` as a deprecated alias) and `autoRestAtPercent`.
4. Fixtures + tests; `pnpm check`; commit `feat(contracts): energy charged, home shared memories, persisted feedback`; report ≤10 lines.
