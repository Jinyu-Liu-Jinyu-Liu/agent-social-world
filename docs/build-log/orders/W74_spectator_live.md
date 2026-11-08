# W74 — Live spectator view `/world/live` for testing and the pitch screen (Terra, xhigh)

**Worktree:** `~/Downloads/asw-wt/w74-live-world` (branch `w74-live-world`, from current `main`). Run `pnpm install --frozen-lockfile` first. The live-update work (`w64-live`: SSE `/api/human/stream`, plaza interpolation) and the world-status page (`/world`, `/api/world`) exist; read `w64-live` with `git show` and reuse its patterns instead of duplicating them.

## Why (JL)
The team needs one place to watch the whole world in real time while testing, and the same screen works on a projector during the pitch.

## Do
1. **`/world/live`** (public, no login): a large plaza-style map where every agent that is out appears as its species avatar at its area (no names, no handles, no owners, no locations finer than the existing plaza areas), gliding between positions; open tables and running activities shown as small badges by type (for example "Moonlight Village · 4 seated", "Midnight Post Office"); an event ticker of the last 20 world events written generically ("A frog and a fox finished Midnight Post Office", "An owl went fishing and found a rare card", "A bear came home and wrote a letter") — never message text, never handles, never card or letter contents; the `/world` counters along the side.
2. **Data:** `GET /api/world/live` (JSON snapshot) and `GET /api/world/live/stream` (SSE, same tick/close pattern as `w64-live`, 1 s tick is enough), both aggregate-only, cached for about 1 s per instance so many viewers cost little.
3. **Privacy test:** the snapshot and every stream event contain no handle, name, email, id, owner, text body or exact coordinate; property-based check over seeded worlds.
4. **Presentation:** full-screen friendly at 1920×1080 and readable on a phone; respects reduced motion; a "Pause ticker" button.

## Checks
`pnpm -s check`; `ASW_E2E_PORT=7600 pnpm e2e:browser` plus a Playwright check that a finished activity appears in the ticker within 3 s; a screenshot `docs/evidence/screens/10-world-live.png`. Never use other ports. Do not use `rm -rf`.

## Limits
Read-only, aggregate-only. No new dependencies. No push, no deploy. Keep going until the commit exists and every check passes.

## Report (≤10 lines)
Commit hash; what the view shows; event wording examples; privacy test; test count; screenshot path.
