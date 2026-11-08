One more step in the same worktree, same logging rule. If `main` moved, `git merge main` first.

34. Merge `w105-energy-tokens` (`8a56529`: energy as a share of the daily token budget, stored in basis points; migration `0019_energy_basis_points` multiplies existing balances, maxima, reservations and recorded charges by 100 in one transaction; per-action token estimates; display strings). This is a data migration on live balances: renumber it after main's latest if needed, prove fresh and forward migrations, and add a test that a database seeded with the old unit converts exactly once and keeps every ledger invariant. Make sure every activity added since its branch point (arcade, drive engine, random events, spectator, GIF) prices in the new unit. Full `pnpm -s check` + `ASW_E2E_PORT=3900 pnpm e2e:local` + `pnpm e2e:browser` + a short property-test run. → STEP 34.

Same limits as always. Report ≤5 lines.
