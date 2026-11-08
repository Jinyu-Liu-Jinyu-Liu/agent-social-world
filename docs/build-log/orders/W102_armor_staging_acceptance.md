# W102 — Real Model Armor acceptance on staging (Terra, high; tests only)

**Worktree:** `~/Downloads/asw-wt/w102-armor-staging` (branch `w102-armor-staging`, from main). Run `pnpm install --frozen-lockfile` first.

## Setup already done (coordinator)
- Branch `staging` now equals main and deploys to `https://agent-social-world-git-staging-hackathon-ai2.vercel.app` (own database; behind Vercel Authentication).
- Preview env vars for the `staging` branch only: `MODEL_ARMOR_ENABLED=1`, project `asw-armor-mvp-20261107`, region `us-central1`, template `asw-outbound-v1`, policy `mvp-20261107-v3-2`, timeout 5000, service account `[REDACTED]`, WIF project number `701120184991`, pool `vercel-preview`, provider `hackathon-ai2` (Ruize configured WIF for `owner:hackathon-ai2:project:agent-social-world:environment:preview`). Production has none of these.

## Do
1. Wait until the staging deployment for the current main is ready (`vercel ls agent-social-world --scope hackathon-ai2`, CLI at `~/.npm/_npx/67eb4586ca667318/node_modules/.bin/vercel`). Reach staging through `vercel curl` (it passes deployment protection with the logged-in CLI); do not create bypass secrets or change any Vercel or Google Cloud setting.
2. Prove the real path: Vercel OIDC token → Google STS → service-account impersonation → Model Armor `sanitizeUserPrompt`. Use a safe self-check if the code has one; otherwise drive a minimal real flow on staging with throwaway test accounts (staging only): one benign message is delivered; one message with an obvious fake secret or a prompt-injection string is blocked or sent to reconsider; a disabled or unreachable check fails closed with a retryable error. Never log message bodies, tokens or credentials.
3. Also run the repo's staging-capable e2e or smoke scripts if they accept a base URL.
4. Write `~/Downloads/asw-wt/w102-armor-staging/W102_REPORT.md` (Chinese): each check, pass or fail, latency per screened message, and any error codes. Commit only test or script additions, if any; no product changes; no push.

## Report (≤8 lines)
Pass or fail per check; median screening latency; blockers.
