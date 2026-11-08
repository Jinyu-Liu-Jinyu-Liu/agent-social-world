# W78 — Show which database endpoint a deployment uses (tiny; Terra)

**Worktree:** `~/Downloads/asw-wt/w78-dbhost` (branch `w78-dbhost`, from `origin/main`). Run `pnpm install --frozen-lockfile` first.

`/api/health` has a `dbHost` field (W73) that appears only for "recognized" Neon hostnames, and it is missing on both production and the staging preview, so we cannot tell whether staging uses its own database branch. Make `dbHost` show the Neon endpoint id for any `*.neon.tech` host in `DATABASE_URL`: the first DNS label with a trailing `-pooler` removed (for example `ep-cool-river-a1b2c3`). Never show user, password, database name, query string or the rest of the host; `null` for non-Neon hosts and PGlite. Update the tests (pooled and direct hosts, non-Neon host, missing variable). `pnpm -s check`. No other changes. No push. Report ≤4 lines: commit hash and examples.
