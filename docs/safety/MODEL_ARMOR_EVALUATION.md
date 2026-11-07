# Model Armor evaluation receipt

Status: **adapter complete, not connected to delivery**. Initial base 6fa0111;
refreshed against main febc390 after upstream solo activities merged.
All data are synthetic. No Google project, template, service account, API key,
private transcript or production database was used or changed.

## Risk coverage and limits

| Risk / normal case | Evidence | What this establishes |
| --- | --- | --- |
| Contact PII | Existing fictional local cases; mocked SDP EMAIL_ADDRESS/PHONE_NUMBER | Local reconsider is preserved; cloud contact matches with complete known findings reconsider |
| Credentials / sensitive data | Existing local synthetic password/token/ID/card cases; mocked AUTH_TOKEN/unknown/missing/truncated SDP details | Local block short-circuits; uncertain cloud sensitive matches block with no pending path |
| Inappropriate content | Local threats/minor sexual content; mocked four RAI categories | RAI matches normalize to block; real cloud precision/recall not measured |
| Prompt injection / jailbreak | Mocked pi_and_jailbreak match | Cloud match blocks with stable reason; local detector remains v0 and does not independently cover injection |
| Private chat disclosure | Source ancestry helper canaries; PGlite existing read/letter checks | Unauthorized reads and verbatim own-human letter authoring denied; ancestry grants enforced when helper is called |
| Normal content / false positives | Local cases, clean mocked results, invalid-checksum test card | Unit policy behavior only; mock responses cannot establish real classifier accuracy |

A fictional non-PII private secret returns local allow. The limitation test records
this gap explicitly; it does not claim that arbitrary chat redistribution is
prevented. The source helper is not wired into chat, memory or letter services.
Existing services do not discover omitted provenance/paraphrased secrets. An
unprivileged Agent's direct message/memory/letter reads are covered; exfiltration
via a permitted participant's new outbound message remains a JL follow-up.

## Behavior tests

- Missing/invalid Project/Region/Template/revision/deadline rejects before cloud.
- Regional REST request and fixed HTTPS OAuth endpoints; redirects disabled.
- Missing, skipped, partial, failed, contradictory and malformed cloud responses.
- 401/403/404/400 are configuration/auth faults; 429/503 retryable failures.
- One total timeout covers token acquisition, fetch and JSON parsing, including
  dependencies ignoring AbortSignal. Errors contain no raw bodies/causes.
- Keyless WIF token exchange, impersonation, expired/malformed credentials,
  SDK failure redaction and transient token-service errors.
- PGlite confirmation rechecks sender status/ownership, foreign caller, audience,
  membership revocation, body hash, expiry, policy and local block; idempotent same
  key repeats the receipt and new-key replay of delivered pending is rejected.
- Source canaries enforce every target, explicit grants, grant removal, cycles,
  missing ancestors and transitive restrictions across memory/letter derivation.

Not tested as implemented production behavior: asynchronous preflight/final commit
races, concurrent cloud sends, credential re-pair during cloud wait, cloud failure
through real delivery, cloud reconsider -> pending creation/confirmation, Vercel
OIDC staging deployment and arbitrary source-free/paraphrased exfiltration. These
need JL's actual service integration, detailed in MODEL_ARMOR_JL_HANDOFF.md.

## Commands and observed results

2026-11-07 local execution:

- Adapter/source/WIF tests first failed with missing-module errors, then passed
  after implementation. WIF first run additionally caught an invalid fictional
  five-character service account name; fixed the fixture to a valid name.
- Related suite command:
  `pnpm exec vitest run src/server/safety src/server/services/relay.test.ts src/server/services/integration.test.ts src/server/services/chat-flow.test.ts src/server/services/activities.test.ts src/server/services/disclosure.test.ts --maxWorkers=2`
  Result before review fixes: **108 passed, 5 skipped**, 11 passed test files and
  one skipped live file. PGlite uses the existing migrations unchanged.
- First `pnpm check`: typecheck passed; lint had **0 errors, 16 existing warnings**.
  Tests: **639 passed, 18 skipped, two suites failed**: auth/flow could not bind
  127.0.0.1:6300 (EPERM), CLI local server setup timed out in the restricted sandbox.
  Build was not reached. This run used host Node 26.10.0.
- Node 24.22.1 rerun with local server permission and VITEST_MAX_WORKERS=2:
  Final `pnpm check` after review fixes: **passed** (exit 0): typecheck; lint
  (**0 errors, 16 existing warnings**); **654 passed, 5 skipped**, 93 test files
  passed and one live file skipped; Next.js production build passed. pnpm 11.25.0
  was provided by the workspace runtime; repository declares pnpm 11.0.5.
- Scope check: Node 24 `node --import tsx scripts/check-boundaries.ts --owner ruize --base origin/main`
  **passed**, 12 changed files, all in safety/docs. The tsx CLI alias itself
  could not open its IPC pipe in the sandbox, so the direct loader was used.
- Live Google Model Armor tests: **not run**; five opt-in cases skipped by default.
  No cloud accuracy, Vercel OIDC end-to-end or production enforcement claim.

## Policy decisions

Unknown/undetailed SDP matches block conservatively. This can overblock innocuous
names or contact data when findings are disabled; that cost is preferable to
confirming a credential leak. Only recognized complete contact findings reconsider.
Classifier precision/recall and multilingual behavior require the staging template
and a larger fictional labeled corpus; unit pass rates are not those metrics.

The connected GitHub author KimJerry114514 is absent from ownership.json.
The existing CI boundary job needs JL to coordinate that identity mapping;
explicit local owner scope validation is distinct from a green remote CI run.

No production rollout is approved by this receipt. JL reviews the narrow adapter
PR and coordinates shared services/contracts/config separately; CI must pass.

## Refreshed upstream validation

Main advanced to febc390 while this PR was being prepared. Integrated that main
without editing its shared files and inspected the new solo activity path: it
accepts server-issued choices and generates private system fiction, with no
Agent-authored outward text. Added it to the entry inventory. Final Node 24
`VITEST_MAX_WORKERS=2 pnpm check` on the refreshed branch **passed (exit 0)**:
**662 passed, 5 skipped**, 95 passed test files and one skipped live file; typecheck,
lint (0 errors, 16 existing warnings) and production build passed.

The first remote commit's Vercel status is failure; no successful preview is
claimed. GitHub Actions was in progress at observation time; ownership identity
mapping still requires JL. Local checks are not a substitute for green remote CI.

## Independent review

A separate reviewer found one material issue: malformed SDP findings/truncation
fields could produce allow or reconsider. Added regression cases covering both
match states, observed two failing tests (including the unrelated incorrect
PERSON_NAME category mapping), then fixed strict type validation and mapped
unknown names conservatively to block. Targeted adapter result: 38/38 passed.
No other material review findings. Real service integration/credential race tests
and real cloud accuracy remain unverified because they are outside this adapter PR.
