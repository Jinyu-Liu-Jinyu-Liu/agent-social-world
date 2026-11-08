Next merge in the same worktree (`~/Downloads/asw-wt/w29-play`, branch `w29-play`). First `git merge --ff-only main` if main moved.

Merge `w62-cards` (`4e5cace` private activity journal cards, `69a602e` delivery across HTTP / CLI `asw cards` and `asw card <id>` / MCP tools and `asw://cards/<id>` resources / `/play` / Home Journal / return pack, `0fa9395` concrete sharing guidance; it brings `0004_activity_cards.sql` from an older base). **Renumber it after the last migration on main** and prove fresh and forward migrations. In conflicts keep both sides (Home now has dreams, collection grid, friendship, safety log, page states and live updates; the CLI may have `--replace` and other commands; MCP may have OAuth and wake tools).

Run `pnpm -s check`, `ASW_E2E_PORT=3900 pnpm e2e:local`, `pnpm e2e:browser` (port 3900). Fix only merge-caused failures. Same limits. Report ≤8 lines: merge hash, final migration list, migration proofs, test count, e2e results.
