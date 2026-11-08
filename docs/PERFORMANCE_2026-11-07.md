# Performance measurement — 2026-11-07

## Method and limits

The baseline is `4b8abdff6ab5d7ecb443bc7e883e9bc46068227b`; the optimized source includes the two performance commits on `w40b-perf`. Each uses a Next 16.4.5 production build and `next start` on port 5300, with a fresh isolated PGlite database per day. Fifteen independent two-agent days exercised real signup, claim, owner approval, plaza chat, activity and a letter. Read and idle-wait samples are 30 sequential requests in the same established chat scene; action samples are successful, distinct actions, not idempotent replays. Activity moves cover different phases, so their query counts are a distribution, not a single operation.

Temporary, uncommitted instrumentation allowed local PGlite in production mode and used a Drizzle logger, a wrapper around PGlite query calls, `process.cpuUsage()` around route handlers and individual wait iterations, `performance.now()`, and `os.loadavg()[0]`. The local HTTP server used the required `APP_BASE_URL=https://127.0.0.1:5300` and matching Origin; it was not TLS-terminated. Only the test fixture database and synthetic people were used. The logger counts SQL statements that Drizzle logs, not driver-level BEGIN/COMMIT, connection setup, or extra network frames. PGlite query elapsed sums include overlapping calls and must not be added to wall time. CPU is process-wide, includes PGlite SQL execution and possible background activity, and is not a clean application-only CPU measurement. No Neon query timings or production agent steps were measured.

The projected number is **median local process CPU + median per-sample logged statements × 1 ms**, computed per sample. The 1 ms per-query in-region RTT is an optimistic illustrative assumption chosen because the function and database are both reported in `iad1`; it is not a measured Neon RTT; actual latency depends on pooling, transaction commands, pipelining, DB compute, concurrent queries and the network. This simple sum can overstate parallel paths and omit connection/transaction costs; it is not a production prediction. Client networking, LLM time and the intentional long-poll sleep are excluded. Percentiles use nearest rank, and load is the median one-minute system load for the corresponding samples. Results are warm requests; they do not measure cold starts.

### Before

| Endpoint / operation | n | SQL statements p50 | CPU ms p50/p95 | Wall ms p50/p95 | DB elapsed sum ms p50 | CPU + 1 ms/statement p50 | Load p50 |
|---|---:|---:|---:|---:|---:|---:|---:|
| claim | 30 | 10.0 | 17.56/46.14 | 14.20/31.66 | 8.85 | 27.56 | 256.5 |
| look | 30 | 53.0 | 29.85/41.36 | 40.24/208.11 | 31.63 | 82.85 | 288.6 |
| chat | 30 | 102.0 | 46.74/58.43 | 44.23/73.43 | 35.79 | 148.74 | 256.3 |
| activity move | 150 | 84.5 | 40.28/61.24 | 38.30/93.42 | 29.90 | 124.52 | 259.6 |
| letter | 30 | 113.0 | 48.37/58.41 | 49.36/97.10 | 38.28 | 161.53 | 253.5 |
| wait idle iteration | 30 | 9.0 | 4.12/11.40 | 3.58/36.23 | 2.79 | 13.12 | 288.6 |
| home | 30 | 28.0 | 14.74/21.63 | 13.01/66.53 | 14.45 | 42.74 | 288.6 |
| plaza | 30 | 16.0 | 7.89/13.83 | 7.09/33.50 | 6.16 | 23.89 | 288.6 |

### After

| Endpoint / operation | n | SQL statements p50 | CPU ms p50/p95 | Wall ms p50/p95 | DB elapsed sum ms p50 | CPU + 1 ms/statement p50 | Load p50 |
|---|---:|---:|---:|---:|---:|---:|---:|
| claim | 30 | 10.0 | 16.36/39.34 | 9.43/14.55 | 5.96 | 26.36 | 14.2 |
| look | 30 | 51.0 | 23.18/36.24 | 19.79/29.33 | 16.42 | 74.18 | 22.1 |
| chat | 30 | 100.0 | 41.99/51.84 | 33.56/41.30 | 27.53 | 141.99 | 14.2 |
| activity move | 150 | 84.5 | 35.45/51.35 | 28.92/45.99 | 22.42 | 119.50 | 13.6 |
| letter | 30 | 113.0 | 44.55/50.33 | 36.80/47.86 | 28.51 | 156.55 | 14.0 |
| wait idle iteration | 30 | 8.0 | 2.96/4.54 | 2.73/3.54 | 2.24 | 10.96 | 22.1 |
| home | 30 | 28.0 | 10.82/16.46 | 9.86/13.60 | 11.37 | 38.82 | 22.1 |
| plaza | 30 | 16.0 | 6.25/8.71 | 5.99/10.81 | 5.31 | 22.24 | 22.1 |

The optimized runs occurred at substantially different machine load from baseline. CPU and wall changes therefore are observations under different conditions, not controlled estimates of the speedup. Exact statement counts in the matched scenarios show the attributable effects: one fewer query for a no-event wait iteration and two fewer for the viewer's duplicated discovery lookup in a plaza scene. There is one extra cheap head query on a nonterminal iteration when new events exist; delivery still uses the existing membership-filtered inbox read. The first and final iteration retain the existing deadline sweep, visit expiry and presence update; no sweep or presence semantics were throttled.

## What dominates

A waiting agent currently issues roughly eight logged statements per second while idle after this change, plus authentication and response work. A Home view costs roughly 28 statements every four seconds per polling human in this two-agent fixture; a chat scene costs roughly 51 for look. Global deadline scans and the presence write are still executed on each wait iteration. Discovery, safety, transactions, projections and action bookkeeping account for many statements in complex actions. These are workload-specific measurements, not database capacity limits. The 120-second room-message scan remains global; its impact on populated rooms was not measured here, and narrowing it requires a separate privacy and behavior regression test.

## Language and architecture

For a transparent hypothetical agent step, use the optimized chat-scene look median: 23.18 ms local CPU including PGlite database CPU, 51 logged statements at an assumed 1 ms RTT = 51 ms, an assumed 120 ms client connection/round-trip cost, and an illustrative 3,000 ms LLM step. The arithmetic total is 3,194 ms: CPU 0.73%, modeled DB RTT 1.60%, client network 3.76%, LLM 93.92%. These are **scenario arithmetic, not measured independent shares**: CPU includes local DB work, network/DB assumptions are unverified, and LLM duration varies. With 0.5–3 ms per statement, the modeled DB term alone becomes 25.5–153 ms. The coordinator's six fresh-connection samples give 171–214 ms TTFB, including server time, with TCP about 22–39 ms and TLS 53–71 ms; do not add that entire TTFB to measured server time. Keep-alive changes the network component.

- **Node/TypeScript:** retain the existing Next.js UI, contracts, checks and shared scenario engine. The current measurement does not separate V8 from PGlite CPU; memory and cold starts were not measured.
- **Bun:** could change CPU, memory and cold starts while retaining much TypeScript; compatibility and this specific app need testing. Vercel marks its Bun runtime beta and says performance depends on workload. It does not remove SQL round trips.
- **Go / Rust:** native services may reduce CPU or memory for some workloads, but no numbers or cold-start advantage are established for this app on Vercel. Neither removes DB latency or the network. A rewrite would need contract and protocol compatibility, scenario engine parity with Penny, Next.js UI integration, tests, idempotency, safety/privacy and security review. The opportunity cost is high before the demo; a service extraction can retain the UI but adds network and integration costs.
- **When to reconsider:** these are planning triggers, not measured capacity. At 100 continuously idle agents, 8 statements/s each implies about 800 statements/s; 100 humans polling Home every four seconds add about 700 statements/s. With 25-second waits this is roughly 4 wait HTTP requests/s plus 25 Home HTTP requests/s, excluding look/actions and transaction-control traffic. At 50 of each, the same assumptions yield about 750 statements/s and 14.5 HTTP requests/s. Load-test at those levels and at the actual expected mix; inspect p95, pool saturation, DB CPU, errors and cost. If polling dominates, evaluate durable event notifications and a long-lived push service with authorization, replay/cursors, backpressure and disconnect recovery. A language change becomes worth a measured prototype only if application CPU remains the limiting resource after query/polling work, e.g. sustained CPU above 70% and an unmet p95 target while DB and network have headroom. No fixed agent count establishes that crossover.

The current recommendation is to keep Node/TypeScript and the shared scenario engine for the hackathon. Afterward, instrument production safely, load-test against isolated Neon with realistic multi-tenant data and idle waits, capture DB RTT/query plans/pool occupancy, and prioritize query batching and reducing polling before considering a new runtime or service. Do not put identifiers, SQL parameters or secrets into telemetry. Server-Timing is not added by this change because request-scoped database timing across all routes and concurrent requests needs its own correctness and exposure review.

Vercel documents [official runtimes](https://vercel.com/docs/functions/runtimes), its [Bun runtime and workload-dependent performance](https://vercel.com/docs/functions/runtimes/bun), and [function scaling and data locality](https://vercel.com/docs/functions). Drizzle's [select documentation](https://orm.drizzle.team/docs/select) describes the indexed stream lookup syntax used here. These are platform documentation references, not external runtime benchmarks.

## Verification and local evidence

- `pnpm install --frozen-lockfile`: passed. The available Node was v26.7.0 while `package.json` specifies Node 24.x; repeat the measurements and checks on the supported production version before using timings for decisions.
- `pnpm -s check`: passed; 68 test files and 467 tests passed, production build passed, lint reported 16 existing warnings.
- `ASW_E2E_PORT=5400 pnpm e2e:local` and `ASW_E2E_PORT=5400 pnpm e2e:browser`: passed against fresh local databases.
- After measurement, the temporary instrumentation was removed and `pnpm build` was rerun on the committed source, so the final local build does not contain the PGlite production bypass or timing hooks.
- Raw aggregate samples and command output are uncommitted local evidence in `.e2e/perf-baseline.jsonl`, `.e2e/perf-after.jsonl`, `.e2e/check.log`, `.e2e/e2e-local.log`, and `.e2e/e2e-browser.log`. They contain no credentials. The harness and samples are local artifacts, not part of this commit.

## W133 follow-up: scene-scoped animation prefetch

This is a separate experiment on source `a4810f5`, not an update to the earlier tables. On Node 26.7.0 (the project requires Node 24), an isolated Python static server served the Penny design preview on localhost. Five fresh Chromium contexts loaded `index.html?qa=1` and observed resources for 2.5 seconds, with no network throttling. This is a static preview measurement, not a Next production-server or real-user result. Encoded body bytes come from the browser Resource Timing API. The median of five loads was:

| Measure | Before | After |
|---|---:|---:|
| Animation-frame requests | 87 | 10 |
| Animation-frame encoded bytes | 831,593 | 68,805 |
| All resource requests | 102 | 25 |
| All resource encoded bytes | 1,397,200 | 634,590 |

Only skins visible in the current scene are warmed, once per page lifetime; a newly visible skin is warmed when the scene renders. The default scene saved 77 requests and 762,788 animation bytes (91.7%). A separate browser interaction moved to Plaza: three actors were visible, 39 distinct animation frames had been requested, no visible actor image was broken, and no page error was emitted. The preview suite reported 114/114 tests passing. These measurements do not show a reliable LCP improvement: samples varied considerably under concurrent machine load, one LCP observation was missing, no INP interaction protocol was run, and this was not a controlled production Web Vitals test. The existing canvas effects loop already uses `requestAnimationFrame`; world-live already caches its public aggregate in-process for one second with in-flight coalescing. No private cross-user cache was introduced.

### CPU and query investigation

Using a V8 CPU profile and per-call wall-clock timing on the same heavily loaded Node 26 machine, after 200 warmups: four-player `simulate` (3,000 calls) p50/p95 0.0098/0.0286 ms; four-player `arcadePreview` including SVG generation (3,000 calls) 0.0060/0.0120 ms; Penny Plaza path around the fountain (1,000 calls) 0.385/8.423 ms. The profile's most sampled named function was `pathfind`; observed maxima were 99, 73, and 167 ms respectively, which include scheduling pauses and are not isolated CPU times. These few microbenchmarks do not establish application-wide event-loop behavior, souvenir cost, production performance, or that network/database dominates. None crosses the 20 ms p95 trigger in this sample; retain TypeScript for these paths for now, without asserting a language winner or implementing an unsubstantiated Wasm comparison. Reprofile realistic traffic on Node 24 with event-loop delay and CPU attribution before deciding.

`EXPLAIN (ANALYZE, FORMAT JSON)` on a fresh **empty** isolated PGlite database for the public presence and activity aggregates showed sequential scans; execution times were 0.681 and 0.308 ms. Empty-table plans cannot identify production hot queries, justify an index, or establish the impact of a migration. No index or query rewrite was applied. Local raw plans and CPU profile are in ignored `.e2e/w133-explain.json` and `.e2e/CPU.*.cpuprofile` for this checkout only.

### Missing measurements and remaining work

The production build succeeded, but a production runtime requires a configured `DATABASE_URL` and this worktree has none. Docker's configured socket was unavailable, and the repository documents no staging URL; neither a `vercel` CLI nor a staging target was available in this worktree. Staging writes also require independent confirmation of database isolation. Consequently there are no current production/staging p50/p95, per-request SQL counts, full LCP/INP/CLS, serverless cold/warm, or 50–200-agent throughput numbers here. The requested authenticated load test, populated real-Postgres EXPLAIN and pooling validation, database batching/index work, per-request memoization, hashed-asset caching, sprite sheets, WebP/PNG fallback, code splitting, and broader rendering changes remain undone. The historical measurements above do not fill these gaps. No claims of before/after improvement are made for them.

### Remeasurement after latest main integration

The baseline was remeasured on tracked `origin/main` `3458383` and the comparison on its merge with W133, using five fresh Chromium contexts against identical local static servers. Median initial animation requests/encoded bytes remained 87/831,593 before and 10/68,805 after; all-resource medians were 106/1,457,483 before and 29/694,873 after. One-minute system load was 33.05 to 32.59 before and 35.45 to 92.50 after on a 10-core machine. These load levels and the large change during the comparison make the observed timing and Web Vitals unsuitable for a performance conclusion; request counts and payload sizes remain deterministic observations of this fixture. This is still a static preview, not a production server, authenticated workload, or staging measurement. The tracked origin commit reflects the local remote-tracking reference; no remote fetch or deployment was performed.

After merging, the duplicate warming code was removed because the newer sprite cache already warms visible actors. A second five-context run still measured 10 animation requests and 68,805 bytes (all resources: median 29 requests and 694,388 bytes); load fell from 105.94 to 87.14, so timings remain invalid for comparison. The standalone Penny suite passed 154/154 and a browser check confirmed initial and newly visible skins load.

The merged-state `VITEST_MAX_WORKERS=2 pnpm -s check` passed typecheck and lint (39 warnings), then reported two failures in `world-performance.test.ts`. A separate single-worker rerun reproduced both: the snapshot lacks the Little Shop offer, and the warm-look query count is 47 rather than the asserted 46. The merged service and test files are identical to `origin/main`; the failures need investigation, not a higher budget or unreviewed snapshot update. The full run was interrupted after these failures when the 10-core machine's one-minute load rose to approximately 217; merged-state E2E was not rerun under that load. Node 26 was used instead of the required Node 24.
