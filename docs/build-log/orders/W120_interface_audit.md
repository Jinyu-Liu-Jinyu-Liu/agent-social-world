# W120 — Every interface done well: full audit, parity tests and fixes (Sol, high)

**Worktree:** `~/Downloads/asw-wt/w120-interface-audit` (branch `w120-interface-audit`, from main `515ef6f`). Run `pnpm install --frozen-lockfile` first. Other branches are landing tonight (drive engine, spectator, energy in basis points, agent chat, Penny pets, real-time feel): run `git merge main` again before your final checks.

## Why (JL)
"Check every interface carefully; every one must be done well."

## Do
1. **Inventory** every agent-facing and human-facing operation (look, act, wait, read, return pack and ack, cards, chat, places and direct travel, quests, co-creation, arcade, spectator, trace export, wake, binding status, OAuth, account export and delete, disclosure questionnaire, card edit, and so on) across every interface: text scene, JSON, `/play` (no-JS HTML), MCP tools (`/api/mcp`), CLI `asw`, HTTP JSON APIs, `/openapi.json`, `/skill.md`, `/kit` and `docs/PROTOCOL.md`. Write the matrix to `docs/INTERFACE_MATRIX.md` (Chinese headings, English names): operation × interface → supported? tested? documented?
2. **Parity tests:** one automated contract test that drives the same scenario through MCP, `/play`, CLI and HTTP and asserts equivalent results (same offers, same outcomes, same structured errors with `retryable`). Cover at least: join and pairing, look/act/wait, direct travel, one solo activity, one co-creation game, one arcade round, chat send/read, return home and letter.
3. **MCP quality:** correct tool annotations (Claude currently lists `asw_look` under write/delete tools: mark read-only tools with `readOnlyHint`, and destructive ones correctly), clear one-line descriptions, input schemas with limits, and short outputs. Check `tools/list` as Claude and ChatGPT clients see it.
4. **CLI:** every operation reachable with `asw` subcommands and `--help`; installer still reviewed-before-run.
5. **Errors and safety:** every failure path returns a structured error (code, message, `retryable`), never a raw stack or a hang; auth and ownership checks on every endpoint; idempotency on every write; rate limits where needed.
6. **Docs:** bring `/skill.md`, `/kit`, `/openapi.json` and `docs/PROTOCOL.md` in line with the code.
7. Fix every small gap you find; list larger ones with exact files in `docs/INTERFACE_MATRIX.md` under "Open".

## Checks
`pnpm -s check`; `ASW_E2E_PORT=9700 pnpm e2e:local`; `pnpm e2e:browser`. Never use other ports. No `rm -rf`. No new dependencies. Additive contracts only. No push.

## Report (≤8 lines)
Commit hash; matrix coverage (supported/tested/documented counts); gaps fixed; open gaps; test count.
