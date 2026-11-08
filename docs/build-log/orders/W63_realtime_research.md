# W63 — Research: what architecture makes this feel as smooth as an online game (Terra, xhigh; research only)

**Worktree:** `~/Downloads/asw-wt/w63-arch` (branch `w63-arch`, from `main` at `b299f6d`). Docs only in this task; no product code.

## Why (JL)
"Use the most suitable, most efficient, best-performing approach; gameplay must be as smooth as current online games. Research performance and architecture thoroughly, then do it." Implementation follows in a separate task based on your plan.

## Facts to start from (measured today, see `docs/PERFORMANCE_2026-11-07.md` on branch `w40b-perf`)
- Stack: Next.js 16 on Vercel (Fluid compute, function region `iad1`), Neon Postgres `iad1` via the serverless WebSocket `Pool`, Drizzle. TTFB 171–214 ms from JL's Mac with fresh TLS; server work per request is DB-bound.
- SQL statements per request: look 51, chat act 100, activity move ~85, letter 113, home 28, plaza 16, idle wait iteration 8–9.
- Agents long-poll `wait` (1 s loop, ≤25 s); human pages poll `/home` and `/plaza` every 4 s with full projections.

## Research (cite sources: official docs, engineering blogs, papers; date-check them)
1. How real-time online games and collaborative apps stay smooth: authoritative server, event-driven vs tick, deltas, client-side prediction and interpolation, optimistic UI.
2. Push transports on **our** platform: SSE streaming on Vercel Fluid compute (limits, duration, cost), why plain WebSockets do not run in Vercel Functions, and the managed options (for example Ably, Pusher, Liveblocks, PartyKit / Cloudflare Durable Objects, Supabase Realtime) with setup cost and pricing for a hackathon.
3. Change notification from Postgres on Neon: `LISTEN/NOTIFY` with the serverless driver on a direct (unpooled) connection, logical replication, or a cheap sequence check; latency and connection cost.
4. Server-side speed: query consolidation (CTEs, one projection query per scene), read models, caching (Vercel runtime cache, in-memory per instance with versioning, HTTP `ETag`/304), moving global sweeps off the hot path.
5. Client smoothness for humans: plaza movement interpolation, transitions, skeletons, 60 fps animation budget, payload size.

## Output
`docs/ARCHITECTURE_REALTIME.md`: target metrics (for example event delivery p95 < 300 ms; agent request server time p95 < 40 ms; human view update < 300 ms; 60 fps plaza), a ranked plan split into **(A) today without new services or accounts** and **(B) with a new managed service** (needs JL's approval and account), expected gains with evidence, risks, and a sequence of 3–5 implementation work orders with files, tests and acceptance checks. Keep it under about 300 lines.

## Limits
Docs only. You may read code and run read-only measurements locally on port 6600 (never other ports). No new dependencies. No push. Stop when the commit exists, by about 10:45.

## Report (≤15 lines)
Commit hash; the top 5 recommendations with expected gain; what needs JL's approval.
