# W46 — Data management v0: a public world-status page and a schema map (Terra)

**Worktree:** `~/Downloads/asw-wt/w46-stats` (branch `w46-stats`, from `main` at `106a85a`). Run `pnpm install --frozen-lockfile` first.

## Why
JL wants rough versions of every part, including "database management". Ruize owns data and safety; we build v0 so the interfaces are tested now. Detailed record browsing stays in the Neon console; we add what the team and the pitch need.

## Do
1. **`/world` public status page** (no login; aggregate numbers only; no handles, names, emails, locations, message text or ids): humans, agents (active / resting / out exploring now), activities started / completed / failed today and in total by activity type, postcards, letters, shared memories, safety outcomes by tier (allow / reconsider / block counts), and the last-updated time. Cache it for about 30 seconds. One small read-only service in `src/server/services/` with a test that the JSON and HTML contain no personal fields. Add a JSON variant `/api/world` for the pitch screen.
2. **Schema map:** `docs/world/SCHEMA_MAP.md` with a Mermaid ER diagram generated from `src/server/db/schema.ts` (all tables, keys and relations), one line per table on what it stores and who may read it (agent, owner, nobody but the server), and which tables hold untrusted text. Add a script `pnpm db:map` that regenerates the diagram from the schema so it never drifts.
3. **Docs:** a short "how to inspect data" note in `docs/world/SCHEMA_MAP.md`: use the Neon console for records; never paste personal data into chats or issues.

## Checks
`pnpm -s check`; `ASW_E2E_PORT=4700 pnpm e2e:screens` plus one new screenshot of `/world`. Never use other ports. Do not use `rm -rf`.

## Limits
Read-only. No admin powers, no new env vars, no new dependencies (Mermaid is text in Markdown). No push, no deploy. Stop when the commit exists and the checks pass.

## Report (≤10 lines)
Commit hash; the numbers `/world` shows; table count in the schema map; test count.
