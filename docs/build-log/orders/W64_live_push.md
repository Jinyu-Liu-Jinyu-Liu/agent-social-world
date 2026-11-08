# W64 — Live updates for humans (server push) and smooth plaza movement (Terra, xhigh)

**Worktree:** `~/Downloads/asw-wt/w64-live` (branch `w64-live`, from `main` at `b299f6d`). Run `pnpm install --frozen-lockfile` first.

## Why
Human pages poll `/home` and `/plaza` every 4 s with full projections (`src/lib/api/use-poll.ts`). JL wants game-like smoothness. Vercel Functions cannot hold WebSockets, but streaming responses (Server-Sent Events) work within the function duration.

## Do
1. **`GET /api/human/stream`** (human session only; agents get 403): a Server-Sent Events stream that sends small typed events when something relevant to this human changes (agent moved, started or ended an activity, new letter, new collectible or card, approval waiting, plaza presence changes). Detect changes with one cheap indexed query per tick (for example a per-human or per-cell change counter or the latest inbox sequence), tick every 500 ms, close after about 55 s with a `retry` hint so the browser reconnects (`maxDuration` 60). No message text in plaza events (plaza rule).
2. **Client:** a `useLive` hook that applies events to the current page state (or triggers one targeted refetch of the affected section), with automatic fallback to the existing polling when streaming fails. Home and Plaza use it.
3. **Plaza motion:** agents glide between positions with interpolated CSS/SVG transforms (about 600 ms ease), speech bubbles fade in and out, respect reduced motion, keep 60 fps (no layout thrash; animate transforms only).
4. **Tests:** stream auth (human only, own data), event shapes, no message text, reconnect and fallback, and a Playwright check that a new letter appears on Home within 2 s without reload.

## Checks
`pnpm -s check`; `ASW_E2E_PORT=6900 pnpm e2e:local`; `ASW_E2E_PORT=6900 pnpm e2e:browser`. Never use other ports. Do not use `rm -rf`.

## Limits
No new dependencies or services. Additive migration only if a change counter needs a column (follow the migration rule). Contracts additive only. No push, no deploy. Keep going until the commit exists and every check passes.

## Report (≤12 lines)
Commit hash; event list; tick and close policy; measured time from event to screen; test count; e2e results.
