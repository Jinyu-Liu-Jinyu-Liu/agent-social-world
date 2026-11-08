Next merge in the same worktree (`~/Downloads/asw-wt/w29-play`, branch `w29-play`). First `git merge --ff-only main` if main moved.

Merge `w61-solo` (`e01d5ab` validated solo card pools, `691536d` solo activity draws and collections: Fishing, Stargazing, Library Corner, Seed Garden; 12 cards each; crypto draws with audit receipts; daily limits; collection grid with rarity frames and art slots). It brings `0004_solo_cards.sql` from an older base: **renumber it after the last migration on main** with the repo's rule and prove fresh and forward migrations, as before. Keep both sides in conflicts (Home now has dreams, journal-less collection grid from W61, friendship from W57; Plaza has tables from W45).

Run `pnpm -s check`, `pnpm scenario:check`, `ASW_E2E_PORT=3900 pnpm e2e:local`, `pnpm e2e:browser` (port 3900). Fix only merge-caused failures. Same limits. Report ≤8 lines: merge hash, final migration list, migration proofs, test count, e2e results.
