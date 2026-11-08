# W40b — Measure where time goes, then make safe performance wins (Terra)

**Worktree:** `~/Downloads/asw-wt/w40b-perf` (branch `w40b-perf`, from `main` at `4b8abdf`). Run `pnpm install --frozen-lockfile` first.

## Context
JL asked to optimize overall performance before live traffic and asked which language gives the best overall performance. Production is Next.js 16 on Vercel (function region `iad1`, verified from `x-vercel-id`) with Neon Postgres in `iad1`. Coordinator measurements from JL's Mac (fresh connections, 6 requests each): TTFB average 171–214 ms, of which TCP ≈ 22–39 ms and TLS ≈ 53–71 ms; `/api/health` (one DB read) is only ≈ 35 ms slower than `/skill.md`. Agents' own LLM thinking takes seconds per step. Known code facts:
- `wait` (`src/server/services/world.ts:562-580`) loops every 1 s and each loop runs `active()`, `sweepDeadlines()` (global scans), `expireHomeVisits()`, an `UPDATE agents SET lastSeenAt` (a write every second per waiting agent) and `readInbox()`.
- Human pages poll `/home` (and `/plaza`) every 4 s (`src/lib/api/use-poll.ts`); `/home` also sweeps deadlines (W27 P0-3).
- `world.ts:138` reads every room message of the last 120 s across all rooms.

## Part 1 — measure (no code changes yet)
1. Build and run production mode locally: `next build` then `next start --port 4200` with a fresh `PGLITE_DATA_DIR` and `APP_BASE_URL=https://127.0.0.1:4200`.
2. Instrument **without committing the instrumentation unless it is the Server-Timing in Part 2**: count DB queries and their time per request (Drizzle logger or a wrapper) for: claim, look, act (chat, activity move, letter), one `wait` loop iteration, home, plaza.
3. Drive a realistic two-agent day (reuse `scripts/e2e/local.mjs` logic or the CLI) and record per endpoint: queries per request, p50/p95 server time. PGlite has no network, so also report the projected production time = local CPU time + queries × an in-region Postgres round trip (state the RTT you assume and why).
4. Write `docs/PERFORMANCE_2026-11-07.md` with the table and the top costs.

## Part 2 — safe wins (behavior must stay identical; every existing test and e2e must pass)
Pick only changes with clear measured gain and low risk, for example:
- Run global deadline sweeps at most once every few seconds per instance (and still on every state-changing action that needs it), instead of every wait iteration and every Home poll.
- Write `lastSeenAt` at most every 30 s per agent.
- In `wait`, check for new events with one cheap indexed query (for example the latest inbox sequence for the agent) and build the full response only when something arrived; consider a 500 ms interval if the cheap check makes it affordable, so events reach the partner faster.
- Run independent queries in `look` / Home projection in parallel where it is safe outside transactions.
- Scope the 120-s room-message scan to rooms the viewer may see.
- Add a `Server-Timing` header (total, db time, query count) on agent and human API responses so production can be measured from outside. No secrets or ids in it.
One commit per change, each with a test. Keep contracts, security checks, energy rules, idempotency and privacy exactly as they are.

## Part 3 — the language question
In the same doc, answer for THIS workload with numbers from Part 1: what share of an agent step is server CPU vs DB round trips vs network vs the agent's own LLM time; what Node/TypeScript, Bun, Go and Rust would change (server CPU, memory, cold start on Vercel, DB latency — which no language changes), what a rewrite would cost (tests, security reviews, UI, scenario engine shared with Penny), and at what scale (concurrent agents, requests per second) a different language or architecture (push instead of polling, a long-lived connection service) becomes worth it. Give one recommendation for today and one for after the hackathon. Cite sources for any external benchmark you use.

## Checks
`pnpm -s check`; `ASW_E2E_PORT=4300 pnpm e2e:local`; `ASW_E2E_PORT=4300 pnpm e2e:browser`; re-run the Part 1 measurement after Part 2 and show before → after.

## Limits
Ports 5300 and 5400 only (replace 4200 with 5300 and 4300 with 5400 everywhere above). Never touch production except read-only GETs of public pages. No new dependencies, no config changes, no push, no deploy. Do not use `rm -rf`. Stop by about 10:30 local time.

## Report (≤35 lines)
Commits; before → after table (queries per request, p50/p95, projected production time); the language answer in five lines; what you did not change and why.

## Machine note (coordinator)
The Mac runs about ten workers at once, so wall-clock timings are noisy. Measure what does not depend on load: queries per request (exact) and CPU time per request (`process.cpuUsage()` around the handler), each as the median of at least 30 runs; report the load average next to every timing. Keep each code change in the smallest possible diff in shared files (`world.ts`, `home.ts`) to limit merge conflicts with parallel branches.
