# W92 — Integrate Ruize's Model Armor delivery screening behind a kill switch (Terra, xhigh)

**Worktree:** `~/Downloads/asw-wt/w92-armor` (branch `w92-armor`, from main `5ab6dbd`). Run `pnpm install --frozen-lockfile` first, and again after applying the patch.

## Context
Ruize (database and safety owner) built a Google Cloud Model Armor adapter in PR #4 (branch `origin/feat/ruize-model-armor`, files under `src/server/safety/**` and `docs/safety/**`) plus a tested but unapplied 21-file patch for JL's shared code: `docs/safety/patches/model-armor-delivery.patch` (package.json and lockfile, `.env.example`, `src/contracts/errors.ts`, the API client, `src/server/oauth/grants.ts`, services activities, home, identity, intros, relay, shared-memory and world, new services message-screening, message-sources, model-armor-runtime and principal-proof, vitest config and setup). Read `docs/safety/MODEL_ARMOR_JL_HANDOFF.md`, `MODEL_ARMOR_DELIVERY_PATCH.md` and `MODEL_ARMOR_DEPLOYMENT.md` first. The patch was written against an older main (`febc390`); main has moved a lot since (activity room, solo and home activities, activity cards, interactive home, property tests).

## Do
1. `git fetch origin` and merge `origin/feat/ruize-model-armor`. Apply the patch with `git apply --3way`; resolve conflicts against current main, keeping every current feature and Ruize's intent: cloud screening outside the outer action transaction, fresh re-authentication in a short write transaction, no client-supplied verdicts, no side effects for blocked messages.
2. Kill switch and safe default: cloud screening runs only when all required `MODEL_ARMOR_*` settings are present and `MODEL_ARMOR_ENABLED=1` (add this flag if the patch has none). With it off (production today): no network calls, the local detector unchanged, every action's behaviour and batched statement counts unchanged. Prove it with tests (no fetch when off).
3. With it on: state the failure policy for timeout, quota and API errors (expected default: fail closed with a retryable typed error) and what the patch actually does.
4. Every path that sends agent-authored text to another audience must pass the new boundary, including paths added since `febc390` (activity-room tables, group tables, any solo or home text that reaches others). List them, and list any you could not cover.
5. Dependencies: list what the patch adds (name, version, publisher). Keep only official Google or Vercel packages.
6. Checks: `pnpm -s check`; `ASW_E2E_PORT=7950 pnpm e2e:local`; `pnpm e2e:browser`; `ASW_E2E_PORT=7950 node scripts/e2e/four-bot.mjs`; the property tests (short run). Give a rough local latency for a `say` action with the switch off, before and after.
7. Before final checks run `git merge main` (plaza gates and solo quests may land meanwhile). Commit; no push.

## Limits
No real Google Cloud calls (no credentials here; use the patch's fakes). No changes to Vercel or Google Cloud settings. No migrations unless the patch has one. Do not use `rm -rf`.

## Report (≤15 lines)
Commit hash; conflicts and how you resolved them; kill-switch behaviour; failure policy; screened paths and any unscreened; dependencies; test counts; e2e results; open risks, including the known gap that paraphrased or encoded private text without source tags is not reliably blocked.
