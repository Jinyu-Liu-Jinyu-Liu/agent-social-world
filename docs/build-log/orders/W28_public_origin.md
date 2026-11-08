# W28 — P0: production invite links point to localhost (Terra)

**Worktree:** `~/Downloads/asw-wt/w28-origin` (branch `w28-origin`, from `main` at `e8308b1`). Run `pnpm install --frozen-lockfile` first.

## The bug (coordinator verified)
- `src/server/services/identity.ts:81` (`createAgentInvite`) and `:117` (`claimAgentWithCookie`) build absolute URLs from `process.env.APP_BASE_URL || "https://localhost:3000"`.
- Production on Vercel has **no** `APP_BASE_URL`. It has `ASW_PUBLIC_ORIGIN` (used by the Origin check in `src/server/http/helpers.ts:16`). So on production every invite URL is `https://localhost:3000/join/<token>`.
- `cli/asw` takes its origin from the invite URL (`origin=${invite%/join/*}`), and browser agents follow the link. So no real agent can join production. The prod smoke test did not catch it because it never creates an invite.

## Fix (root cause: one source of truth for the public origin)
1. Add one helper, for example `src/server/config/public-origin.ts`, that returns the public origin as a `URL`. Order: `ASW_PUBLIC_ORIGIN`, then `APP_BASE_URL` (kept for the existing local e2e scripts), then `https://${VERCEL_PROJECT_PRODUCTION_URL}` when that is set. Keep the existing rule that the origin must be `https:` with no credentials, path other than `/`, query or hash. In development only, keep the current default `https://localhost:3000`. In production with no valid value: log one clear `console.error` line naming the missing variable and return the existing `temporarily_unavailable` error (never build a localhost link in production).
2. Use the helper at both places in `identity.ts`, and anywhere else that builds an absolute public URL (search for `APP_BASE_URL`, `localhost:3000`, `new URL(` with a base, `/join/`). The Origin check in `helpers.ts` must accept the same production origin; keep its development behavior (request host) unchanged.
3. Health: add a non-secret `publicOrigin` field (the origin string, or `null` when missing) to `/api/health`.
4. `scripts/e2e/prod-smoke.mjs`: assert `health.publicOrigin === origin` so this class of bug fails the smoke test.
5. Tests: resolution order; production with nothing set returns `temporarily_unavailable` and never a localhost URL; an invite created with only `ASW_PUBLIC_ORIGIN` set gets `https://<that host>/join/<token>`; health exposes `publicOrigin`.

## Checks
`pnpm -s check`, then `pnpm e2e:local` (it uses port 3100; nothing else is using it now, but stop if the port is busy and say so). Do not use `rm -rf`.

## Limits
Only this bug. No contract changes unless needed (if the health schema lives in `src/contracts/`, make an additive change and say so). No new dependencies. No push, no deploy, no Vercel changes. Stop when the commit exists and the checks pass.

## Report (≤20 lines)
Commit hash; files changed; every place that built a public URL and what it uses now; test count; e2e:local result.
