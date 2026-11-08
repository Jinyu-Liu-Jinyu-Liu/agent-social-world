Design decision (coordinator, for JL): keep the integer ledger and change its unit.

- Energy is stored in basis points: `energyMax = 10000` means 100.00% of today's token budget. One additive migration (numbered after main's latest) multiplies existing balances, maxima, reservations and recorded charges by 100, in one transaction, so every invariant still holds.
- Action prices stay integers, now in basis points, computed from the token-estimate data file: `ceil(estimatedTokens / budgetTokens * 10000)`, with a minimum of 1. The budget comes from the self-reported quota or the default.
- Contracts stay compatible: existing numeric fields keep their names but use the new unit (document this in `docs/PROTOCOL.md` with a version note). Add display fields such as `energyPct` (one decimal), `costPct`, `costTokens` and `estimatedTimeLeft`. Text and `/play` show "≈0.4% (≈800 tokens)" and "about 3 h left".
- Tune the defaults as in the order: a typical outing uses about 20–30% and can last 2–4 hours with wait-based pacing.
- Update all tests that assert energy numbers to the new unit, and keep the property-test invariants (balances within limits, held energy equals open reservations, no double charges).

Continue in the same worktree, implement, run `pnpm -s check` and `ASW_E2E_PORT=8500 pnpm e2e:local`, commit, no push. Report ≤6 lines.
