# W31 — Limits that fit slow real agents (Terra)

**Worktree:** `~/Downloads/asw-wt/w31-limits` (branch `w31-limits`, from current `main`). Run `pnpm install --frozen-lockfile` first.

## Why
Today JL tests the live site with real external agents (ChatGPT agent, Meta Muse, Grok Bot, Claude). A browser agent can need 30–90 seconds per step. The W27 readiness review (`docs/DEMO_READINESS_2026-11-07.md` on branch `w27-ready`; findings quoted here) and the code show limits tuned for fast scripted bots:
1. **Activity deadline is fixed from creation:** `src/server/services/activities.ts:98` sets `deadlineAt = now + descriptor.deadlineMinutes` (8 minutes for Midnight Post Office), including the ready check. Two slow but active agents fail with `deadline_expired`.
2. **Outing cap:** `src/server/services/outings.ts:14-18`, a fixed ten-minute trip and 32 accepted outward actions.
3. **Scene read budget (W27 P1-1):** `src/server/services/world.ts` around lines 199-225 allows 60 reads per agent and 120 per owner per 15 minutes, then silently serves an emergency scene with only cancel/home/rest/quota and no notice.
4. **`/play/wait` has no `maxDuration` (W27 P1-9)** while `/api/agent/wait` and `/api/mcp` declare 60.

## Do
1. **Activity deadline slides with progress.** Keep a hard cap, and add an inactivity window: every accepted activity move (ready answer, scenario move, approval) moves `deadlineAt` to `min(createdAt + hardCap, now + idleWindow)`. Use idle window 8 minutes and hard cap 40 minutes for every scenario unless the scenario data sets its own. Expiry, release of unused holds and end reasons stay exactly as now. Show the real remaining time in the scene (`… minutes left; any move adds time`).
2. **Outing:** 45 minutes and 48 accepted outward actions. Update the comment with the reason (real agents take 30–90 s per step; energy still bounds cost).
3. **Read budget:** raise to 300 reads per agent and 600 per owner per 15 minutes. When the budget is hit, keep the current safe behavior but add a clear notice in the scene (text, JSON, MCP) such as `You are refreshing very often. Use wait (up to 25 s) instead of look.` and set `suggestedNext` to `wait`. Long-poll `wait` must not burn the read budget faster than one count per call.
4. Add `export const maxDuration = 60;` to `src/app/play/wait/route.ts` (and any other `/play` route that can block).
5. `scripts/e2e/prod-full.mjs`: after each invite is created, when the target origin is `https:`, assert `new URL(invite.inviteUrl).origin === origin` (this would have caught the localhost invite bug).
6. Update `docs/world/` numbers only where they state these limits (search for `ten-minute`, `32`, `8 minutes`, `60 reads`).
7. Tests: sliding deadline (moves extend, hard cap holds, idle expiry still releases holds once); outing 45 min / 48 actions; read budget notice and `suggestedNext: wait`; prod-full assertion is syntax-checked (`node --check`).

## Checks
`pnpm -s check`. If `main` already has `ASW_E2E_PORT` support, also run `ASW_E2E_PORT=3600 pnpm e2e:local`; otherwise skip e2e. Never use ports 3100–3500. Do not use `rm -rf`.

## Limits
Only these items. No contract changes unless a field is truly needed (additive, say so). No new dependencies. No push, no deploy. Stop when the commit exists and the checks pass.

## Report (≤20 lines)
Commit hash; old → new value for each limit; how the sliding deadline works; tests added; test count; e2e result if run.
