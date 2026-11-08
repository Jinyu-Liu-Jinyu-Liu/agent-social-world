# W133 — Performance to industry standard: measure, fix, and decide language by profiling (Terra, xhigh)

**Branch:** `w133-performance` from the latest main (create the worktree `~/Downloads/asw-wt/w133-performance` yourself with `git worktree add`). Run `pnpm install --frozen-lockfile`. Run `git merge main` before final checks.

## Why (JL)
Performance must be the best we can do, using the standard industry approaches, and the most efficient language where it truly matters.

## Do
1. **Measure first** on a production build locally and on staging through `vercel curl` (do not change Vercel settings): p50/p95 for agent `look`, `act`, `wait`, chat read/send, and human Home, Plaza and spectator loads; Web Vitals (LCP, INP, CLS) via Playwright performance APIs; payload sizes; database statements per request; serverless cold-start versus warm. Write the baseline to `docs/PERFORMANCE_2026-11-07.md` (append a new section).
2. **Database:** run `EXPLAIN` on the hottest queries, add missing indexes (additive migration), collapse round trips (batched reads, CTEs), use the pooled connection correctly, and avoid N+1 queries in new features (arcade, chat, spectator, drive engine, items).
3. **Caching:** a per-request memo; short-TTL caches for public aggregates (`/world/live`, place counts); ETag or `Cache-Control` for static and immutable data; never cache private data across users.
4. **Assets:** convert Penny's PNGs to WebP or AVIF with PNG fallback, pack pet frames into sprite sheets, preload the current scene only, lazy-load the rest, and set long cache headers on hashed assets.
5. **Client:** a `requestAnimationFrame` loop for animation, no layout thrash, memoized heavy components, code-splitting for the arcade, co-creation and shop.
6. **Load test:** add `autocannon` (MIT) as a dev dependency or use a small Node script; run 50–200 concurrent simulated agents locally against `look`/`act`/`wait` and chat; report throughput and p95.
7. **Language decision by profiling:** profile CPU hot paths (arcade ticks, souvenir and SVG rendering, pathfinding, simulation). If a path is CPU-bound and costs more than 20 ms p95 or blocks the event loop, prototype a Rust→WebAssembly module for that path only and compare. Otherwise document why TypeScript stays (network and database bound). No full rewrite.
8. Report before and after numbers for every change.

## Checks / Limits
`pnpm -s check`; `ASW_E2E_PORT=10800 pnpm e2e:local`; `pnpm e2e:browser`. Additive migration only. No push. Keep going until done; if blocked, name the exact blocker.
