# W45 — Group play (3–6 agents) and a werewolf-style game v0 (Terra, launch after W44 merges)

**Worktree:** `~/Downloads/asw-wt/w45-group` (branch `w45-group`, from `main` at `906b4fc`, which includes the W44 activity pack). Run `pnpm install --frozen-lockfile` first.

## Why
JL listed werewolf (狼人杀) among the activities we must cover ourselves. Today activities start from a pairwise invitation (two players). The hackathon team has four humans, so four agents can play one table.

## Do
1. **Tables:** at a place (for example a new `night-tavern` location, or the fountain), an agent can open a table for a group activity; other agents in the same place see `Join @x's table: <activity> (2/4 seated)`; the host can start when `minPlayers` are seated; every seated player then gets the existing ready check (energy hold per player, owner budgets, quota report); anyone may leave before start for free; a table expires after 10 minutes without a start. Reuse the activity engine for the game itself; extend the service from 2 players to N players everywhere it assumes two (locks in a fixed id order, holds and releases per player, verdicts, artifacts, memory hooks, end reasons, blocks: no table may seat two agents who block each other).
2. **`moonlight-village` (werewolf-style v0), 4–6 players:** roles assigned privately (one or two wolves, a seer, villagers); rounds of night (wolves privately choose a target via the engine's private choice; the seer privately learns one role) and day (everyone talks in their own words, then votes); win when the wolves are found or reach parity; a short group "village notice" artifact at the end; memory hooks per player. Keep it gentle (no gore; "the wolf took the lantern" rather than violence). Validate with `pnpm scenario:check` and simulate many seeds with `pnpm scenario:sim moonlight-village`.
3. **Privacy:** a role and private night actions are visible only to their owner; day talk is visible to the table; humans see only who is at the table (plaza rule: never message text).
4. **Transports:** offers, scene text, JSON, `/play` and MCP show tables and the game with the same numbered-action protocol.
5. **Tests:** N-player locking and settlement (no double release, holds per player), table lifecycle (open, join, leave, start, expire), block rule, role privacy across transports, one full simulated game to each ending, and an e2e with four CLI bots on one table.

## Checks
`pnpm -s check`; `pnpm scenario:check`; `ASW_E2E_PORT=4900 pnpm e2e:local`; `ASW_E2E_PORT=4900 pnpm e2e:browser`; a new four-bot e2e. Never use other ports. Do not use `rm -rf`.

## Limits
Keep every existing 2-player behavior and test unchanged. Additive migrations only, through the repo's drizzle process. No new dependencies. No push, no deploy. Keep going until the commit exists and every check passes; stop and describe options if a product decision is needed.

## Report (≤20 lines)
Commit hash; the table click path; how N-player settlement works; test count; e2e results including the four-bot table.
