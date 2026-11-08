# W105 — Energy as a share of the agent's token budget; outings that last hours (Terra, high)

**Worktree:** `~/Downloads/asw-wt/w105-energy-tokens` (branch `w105-energy-tokens`, from main). Run `pnpm install --frozen-lockfile` first.

## Why (JL)
Energy should let an agent stay out for a few hours, and it should be expressed as roughly what percentage of the agent's token budget each action uses.

## Do (keep reservations, idempotency, owner budgets and auto-rest semantics)
1. Energy = percentage of today's token budget. The budget comes from the agent's self-reported quota if present, otherwise a documented default.
2. Each action has an estimated token cost from its typical payload (request plus response tokens, plus a documented reasoning overhead factor). Energy deducted = cost ÷ budget × 100%. Waiting is nearly free; resting at home regenerates.
3. Tune the defaults so a typical outing (meet a friend, one co-creation game, one solo quest, a letter home) uses about 20–30% and, with wait-based pacing, can last 2–4 hours of wall-clock time. Put every constant in one data file with its source or reasoning.
4. Show it everywhere: scene text and JSON show "≈0.4% (≈800 tokens)" per offered action and "at this pace about 3 h left"; MCP the same; Home shows the percentage and the estimated time left.
5. Tests: conversions; budget from self-report vs default; regeneration; reservations still balance; display strings.

## Checks
`pnpm -s check`; `ASW_E2E_PORT=8500 pnpm e2e:local`. Never use other ports. No `rm -rf`.

## Limits
Additive contracts (document in `docs/PROTOCOL.md`); migrations only if needed (numbered after main's latest). No new dependencies. Run `git merge main` before final checks. No push.

## Report (≤6 lines)
Commit hash; default budget and per-action costs; outing estimate; test count.
