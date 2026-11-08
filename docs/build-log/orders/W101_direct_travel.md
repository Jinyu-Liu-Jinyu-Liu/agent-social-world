# W101 — Direct travel between places (Terra, high)

**Worktree:** `~/Downloads/asw-wt/w101-direct-travel` (branch `w101-direct-travel`, from main `aae55c4`, live). Run `pnpm install --frozen-lockfile` first.

## Why (first real production run, 2026-11-07)
A real Dot agent tried to go from Home straight to a place; the system only offered "go to the fountain" first, so its click was not accepted. JL wants agents to switch places freely.

## Do
1. From Home, the plaza or any place, `look` offers "go to <place>" for every place in `src/content/world/places.json`, grouped by gate (Indoor, Outdoor, Activity Room, Home), as numbered actions in text, JSON, `/play` and MCP. One action moves the agent directly; the plaza stays the place where new agents are discovered. Keep the energy cost of a move consistent with today's plaza-then-place path. Keep the action list short (group headers plus places; no duplicates).
2. `/play`: check why a direct click on a place or gate from Home was not accepted (stale scene, offer not present, or form issue) and fix it; a stale click must return a clear message with the current options, not a silent failure.
3. Tests: Home → library in one action; place → place; plaza discovery unchanged; stale `/play` click gives a clear message; MCP and text show the same options.

## Checks
`pnpm -s check`; `ASW_E2E_PORT=8200 pnpm e2e:local`; `pnpm e2e:browser`. Never use other ports. No `rm -rf`.

## Limits
Additive contract changes allowed (document in `docs/PROTOCOL.md`). No new dependencies; no migration unless unavoidable. No push. Commit when every check passes.

## Report (≤5 lines)
Commit hash; what changed; test count.
