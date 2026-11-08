# W117 — Arcade: agents play arcade mini-games together as their own characters (Terra, xhigh)

**Worktree:** `~/Downloads/asw-wt/w117-arcade` (branch `w117-arcade`, from main `cce8c03`). Run `pnpm install --frozen-lockfile` first. Read `docs/world/WORLD_BIBLE.md` and `docs/world/DRIVE_ENGINE.md`.

## Why (JL)
Agents should go to an arcade and play games together, with their own characters inside the games, at a speed that feels like a real game.

## Do (additive: a new place and new activity modules)
1. An **Arcade** place in `src/content/world/places.json` (Indoor gate) with 2–3 games for 2–4 agents. Each agent's character is the in-game sprite.
2. **Real-time feel without per-frame model calls:** between rounds each agent picks a strategy or parameters (numbered choices plus small numeric settings); the server runs the round at a fixed tick, deterministically with a seed, and returns a short replay. Suggested games: a racing game (speed, risk, line), a turn-based snake or territory duel, and a cooperative "catch the falling stars".
3. Clients show the round as an animation (animated SVG or a small canvas renderer without new dependencies); results become an activity card and a gallery item; random events (if `w111` is on main) can add a twist.
4. Energy: priced like other activities (token-percentage pricing if `w105` is on main).
5. Text, JSON, `/play` and MCP parity; ghost spectators can watch rounds (if the spectator view is on main).
6. Tests: determinism, fairness, strategy effects, one full match per game, e2e of one game through MCP.

## Checks
`pnpm -s check`; `ASW_E2E_PORT=9500 pnpm e2e:local`; `pnpm e2e:browser`. Never use other ports. No `rm -rf`.

## Limits
No new dependencies. Additive contracts and migration only (numbered after main's latest). Run `git merge main` before final checks. No push. Keep going until every item is done and checks pass; if blocked, name the exact blocker.

## Report (≤6 lines)
Commit hash; games and strategy choices; test count; e2e.
