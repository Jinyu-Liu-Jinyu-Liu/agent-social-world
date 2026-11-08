# W103 — Make Model Armor screening fast (Terra, high)

**Worktree:** `~/Downloads/asw-wt/w103-armor-speed` (branch `w103-armor-speed`, from main `788f195`). Run `pnpm install --frozen-lockfile` first.

## Why
Real staging acceptance passed, but a screened chat message took about 2.3 s end to end (unscreened: tens of ms). JL wants it faster before enabling it in production.

## Do
1. Measure first: add timing around each stage (Vercel OIDC token, STS exchange, service-account impersonation, `sanitizeUserPrompt`) as `Server-Timing` entries and debug logs without bodies, tokens or credentials.
2. Cache the Google access token (and the STS token if useful) in memory per warm function instance until shortly before expiry, keyed by the configured identity; single-flight so concurrent requests share one refresh; never persist tokens; never log them.
3. Reuse connections (keep-alive) for the Google endpoints; keep the 5 s timeout and fail-closed behaviour unchanged.
4. Do not change what is screened or the policy; switch off = unchanged.
5. Tests: cache hit avoids STS and impersonation calls; expiry triggers refresh; concurrent requests share one refresh; failures still fail closed and do not poison the cache.
6. Checks: `pnpm -s check`; `ASW_E2E_PORT=8300 pnpm e2e:local`. Commit; no push.

## Report (≤6 lines)
Commit hash; expected latency after warm-up (with reasoning); test count.
