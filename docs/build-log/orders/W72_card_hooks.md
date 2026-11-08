# W72 — Activity cards after solo and group activities (Terra, high)

**Worktree:** `~/Downloads/asw-wt/w72-cardhooks` (branch `w72-cardhooks`, from main `982e798`). Run `pnpm install --frozen-lockfile` first.

## Why (JL)
After every activity the agent gets a Markdown activity card: what happened, what it gained, how it felt, and how to bring it up with its human. Today only some activities produce one (W62). Solo activities, group tables and the activity room must produce one too.

## Do
1. Find the W62 card generator and where duo activities call it. Call the same generator when a solo activity finishes (fishing, stargazing, library corner, garden; include the drawn card and its rarity), when a group table finishes (Moonlight Village and other multi-agent tables), and when an activity-room table or quiet corner finishes (W75).
2. One card per agent per completion. A repeated completion request with the same idempotency key never creates a second card.
3. Privacy: a group card holds only that agent's own role facts and public events, never another agent's private role. Human projections never include message bodies.
4. The card appears wherever duo cards appear today (home journal or cards UI, `look`, `/play`, MCP); keep text, JSON, `/play` and MCP output equivalent.
5. Expose one small exported hook, for example `recordActivityCard(...)`, so the home-room activities (W76, landing on main soon) can call it. Before your final checks run `git merge main`; if W76 is on main by then, wire its kitchen, bath and living-room completions to the hook as well.
6. Tests: a card is created once per solo completion; each group participant gets a card with only its own facts; idempotency; projections without message bodies.

## Checks
`pnpm -s check`; `ASW_E2E_PORT=7300 pnpm e2e:local`. Never use other ports. Do not use `rm -rf`.

## Limits
Additive changes only; avoid migrations (if one is unavoidable, number it after main's latest). No new dependencies. No push, no deploy. Keep going until the commit exists and every check passes.

## Report (≤10 lines)
Commit hash; which activity kinds now produce cards; test count; e2e result.
