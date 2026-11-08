# W73 — Make Vercel preview deployments work as a staging environment (Terra, high)

**Worktree:** `~/Downloads/asw-wt/w73-staging` (branch `w73-staging`, from current `main`). Run `pnpm install --frozen-lockfile` first.

## Why
JL wants a place to watch and test in real time without touching production data. A `staging` branch pushed to GitHub gets a Vercel preview deployment with a stable branch URL. Today `publicOrigin()` (`src/server/config/public-origin.ts`) prefers `ASW_PUBLIC_ORIGIN` (Production-only) and then `VERCEL_PROJECT_PRODUCTION_URL`, so a preview would build links to production and reject its own same-origin POSTs.

## Do
1. In `publicOrigin()`: when `VERCEL_ENV === "preview"`, use `https://${VERCEL_BRANCH_URL}` (fall back to `https://${VERCEL_URL}`), ignoring `VERCEL_PROJECT_PRODUCTION_URL`; keep production and development behavior exactly as now. An explicit `ASW_PUBLIC_ORIGIN` set for the Preview environment still wins.
2. `/api/health` already shows `env` and `publicOrigin`; add `dbHost` as the database host's first label only if it is safe and non-secret (for example the Neon endpoint id prefix), so the team can see that staging uses a different database than production. If it cannot be shown without exposing secrets, skip it and say why.
3. `scripts/e2e/prod-smoke.mjs` accepts any HTTPS origin via `ASW_E2E_ORIGIN` (it may already); document `ASW_E2E_ORIGIN=https://<staging-url> pnpm e2e:prod-smoke` in `docs/E2E.md`.
4. `docs/STAGING.md`: the flow (integration branch → `staging` branch → preview URL → test → promote to `main`), the two settings JL must check (Neon preview branching or a dedicated staging branch database; Vercel Deployment Protection for previews), and what does not work on staging (Google sign-in unless JL adds the staging callback and Preview env vars; wake-ups without the signing key).
5. Tests for the preview origin rules (preview with branch URL, preview with only `VERCEL_URL`, explicit override, production unchanged).

## Checks
`pnpm -s check`. Never start servers on ports other than 7500. Do not use `rm -rf`.

## Limits
No dependency or config changes beyond this code. No push, no deploy, no Vercel or Neon changes. Stop when the commit exists and the checks pass.

## Report (≤8 lines)
Commit hash; origin rules; health field decision; test count.
