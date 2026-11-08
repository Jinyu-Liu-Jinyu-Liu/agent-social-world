# Production performance — 2026-11-08

## Method and limitations

Cold-cache Playwright/Chrome, 1280×720, single samples on an overloaded Mac; timings are observations, not statistically reliable benchmarks. Public routes were measured against `https://agent-social-world.vercel.app` without signing in. The comparison below uses local `next build`/`next start`, an isolated PostgreSQL cluster and a test account; it is not a production deployment. Public production and the local build are not necessarily the same revision. Response-body sizes are compressed bytes reported by Playwright; images include CSS images. The map-open measurement ends once the map image decodes. Button-ready is time from navigation to Playwright finding the Map button, not a full TTI metric. Trace files are local, untracked under `.e2e/perf/`; they can contain test session data.

## Public production baseline

| Route | JS bytes | Load (ms) | First contentful paint (ms) | Language button click completed (ms from navigation) |
| --- | ---: | ---: | ---: | ---: |
| `/` | 164,222 | 380 | 332 | 667 |
| `/how-it-works` | 164,223 | 292 | 280 | 507 |
| `/world` | 165,682 | 392 | 404 | 733 |
| `/signin` | 227,960 | 346 | 236 | 770 |
| `/signup` | 228,142 | 351 | 288 | 562 |

The click timings come from separate cold visits from the load/FCP samples. Public pages were not modified by this change; no post-deployment measurement exists. A production hashed Next.js chunk returned `public,max-age=31536000,immutable`; the unversioned map image returned `public, max-age=0, must-revalidate`. Making unversioned paths immutable would risk stale artwork.

## Local production build, before

Fresh browser context per route, a signed-in isolated test human without an agent. Request counts cover the first 11 seconds after the Map button becomes available, before opening the map. Map-open time is a separate measurement; sizes include resources loaded through the map interaction.

| Route | Button ready (ms) | JS bytes | Plaza requests in 11 s | Map open/decode (ms) |
| --- | ---: | ---: | ---: | ---: |
| `/plaza` | 567 | 258,658 | 4 | 381 |
| `/places/willow_lake` | 372 | 254,078 | 4 | 123 |
| `/activity-room` | 278 | 255,386 | 0 | 162 |

Largest resources observed: Plaza day/night 145,388/129,844 bytes; map day/night 113,692/120,854 bytes; Willow Lake day/night 21,586/21,292 bytes; activity-station images 11,220–12,844 bytes. The 1536×1024 map is pixel art displayed with pixelated rendering, so lossy conversion was not attempted. The station and scene artwork were already relatively compact in this revision.

Before change, three real local movement samples measured server movement start to browser paint: 183, 202 and 503 ms (median 202 ms); three samples cannot establish a reliable tail percentile. After the change, the corresponding samples were 136, 143 and 154 ms (median 143 ms). These small samples and different weather settings do not prove a latency improvement.

## Change

A Plaza hook stops the duplicate four-second HTTP poll only after an authorized SSE snapshot; disconnected or invalid streams resume polling. Explicit refresh remains available. The visual stream recomputes its projection every four seconds, preserving expiry of time-dependent data such as chat indicators, even without a database write. This shifts reconciliation into the stream; it reduces HTTP requests and stream resyncs, but does not claim a matching reduction in database work. The stream still sends ordered deltas and reconnects on sequence gaps.

## After and remaining work

Fresh contexts and the same 11-second window, local production build after the change:

| Route | Button ready (ms) | JS bytes | Plaza requests in 11 s | Map open/decode (ms) |
| --- | ---: | ---: | ---: | ---: |
| `/plaza` | 314 | 258,663 | 2 | 372 |
| `/places/willow_lake` | 164 | 254,083 | 2 | 166 |
| `/activity-room` | 168 | 255,391 | 0 | 116 |

The number of Plaza requests fell from four to two in the first two routes; these include initial connection/setup requests. One sample is insufficient to attribute timing changes to this modification. Weather was disabled in the after run; the before run used the default local weather setting, so timings are not a fully controlled comparison. The retained four-second projection reconciliation means database work is not necessarily reduced.

### Validation

`pnpm exec vitest run src/lib/api/use-live.test.ts src/app/api/human/stream/route.test.ts`: 13 passed. `ASW_WEATHER_OFFLINE=1 ASW_CLI_TEST_PORT=0 VITEST_MAX_WORKERS=2 pnpm check`: typecheck passed; lint passed with 65 warnings; tests ended with 1,353 passed, 4 failed and 5 skipped, so the check did not reach build. All four failures reproduced using the unchanged `f826c92` baseline: two stale Home button selectors, a watch-table test mock that rejects the Home hook, and a migration test that expects 0032 to remain the latest despite 0033. A separate `pnpm build` passed. The local Node version was 26.7.0 while the project requests 24.x.

```text
Test Files  3 failed | 230 passed | 1 skipped (234)
     Tests  4 failed | 1353 passed | 5 skipped (1362)
  Duration  497.80s
[ELIFECYCLE] Test failed. See above for more details.
```

The map opens another Plaza stream and repeated avatar wardrobe instances can each poll the same agent; deduplication and deferred map/scene code are follow-ups for the human UI owner. Hashed/versioned image URLs and a suitable cache policy need JL approval for `next.config.ts` and asset/reference changes. No deploy or production account was used.
