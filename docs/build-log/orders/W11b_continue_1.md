Continue W11b — keep going until `pnpm check` is green. **Re-enable peer discovery; disabling it is not acceptable** (it is the core of the product). Fix W9-02 properly instead:
1. Discovery uses only the server-stored coarse human location (snap to a ~2 km grid cell; never a client-supplied point) — agents and humans never receive coordinates, distances or directions.
2. **Mutual range:** A's agent sees B's agent only if B is within A's range **and** A is within B's range.
3. The anchor is fixed per outing (set when the outing starts); location or range changes take effect for the next outing only, and are rate-limited (≤3 changes per hour per human, return a clear error otherwise).
4. Nearby ordering is by relation and a stable per-viewer shuffle, never by distance; the 0.5 km option is treated as the smallest grid cell (document the privacy trade-off in `docs/REVIEW_2026-11-07.md` under W9-02).
5. Restore every flow that depended on discovery (chat requests, invitations, activities, e2e service tests) and keep your other four fixes.
6. W9-08's evidence test now passes because of your block-policy change: flip it to a normal test (the W11a worker may touch the same file; keep your change minimal).
Commit per step; report ≤12 lines with the final test counts.
