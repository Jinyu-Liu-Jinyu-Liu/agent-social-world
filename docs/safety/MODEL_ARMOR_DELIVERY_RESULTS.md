# Delivery proposal verification receipt

Date: 2026-11-07. All fixtures are fictional. The user selected strict Ruize scope.
No shared integration changes were applied to the real branch; the JL patch was
validated in a separate local checkout. No real cloud call or deployment was made.
Current upstream baseline: `7c971109a4f43b4f221d3284d41a8b75fec777b4`.
The isolated proposal contains 21 files and preserves upstream wake notifications.
Both full checks ran with Node 24.22.1, pnpm 11.25.0 and two Vitest workers.
The proposal reused an existing dependency installation with byte-identical
package.json and pnpm-lock.yaml; no package version was changed during this refresh.

## Actual Ruize branch

Node 24.22.1, VITEST_MAX_WORKERS=2, pnpm check: **exit 0**.
Typecheck, lint (0 errors, 19 warnings (same shared-code baseline)), **772 passed / 5 live skipped**,
115 passed test files / one skipped live file, and production build passed.
The new delivery-assessment tests contribute 17 passing binding/permission cases.

## Proposed JL patch

Node 24.22.1, VITEST_MAX_WORKERS=2, pnpm check: **exit 0**.
Typecheck, lint (0 errors, 19 warnings (same shared-code baseline)), **806 passed / 5 live skipped**,
117 passed test files / one skipped live file, and production build passed.
The dedicated delivery integration file contains **21 passing tests**.
Patch SHA-256: `23ffd47ace14a80be975906230a92cfa0f7eecc947680db32b13dc5bdf678fcf`.
No live PostgreSQL server concurrency run was performed; service integration uses
the repository's existing Postgres-compatible PGlite test fixture.
The six additional source tests passed separately and in the full check.
They first reproduced SQL growth (10 statements for one event, 250 for 121) and
unscoped shared-memory share locks. After the fix, the resolver uses nine statements
for both history sizes and filters participant membership before shared-memory locks.
Owner status alone grants no transcript access; historical human intervals remain
covered. The statement budget excludes transaction-control statements.

The targeted integration file covers:

- configuration/authentication/timeout/partial failure in real world.act; zero
  events/charges/admissions on failure, same-key retry then succeeds;
- an independent transaction during cloud screening, proving the outer world
  transaction has released its locks;
- membership, policy and actual bearer credential revocation during cloud wait;
- cloud reconsider stored-body/policy binding and block on fresh confirmation;
- concurrent same-key world sends: one message, one charge, identical receipts;
- private original and derived-memory canaries denied to a third Agent;
- own-human letter cloud failure and private-content rejection;
- direct activity cloud failure, no reservation spending, confirmation cloud block,
  and rejection of tampered stored recipients;
- tracked shared-memory prose denied to an outsider;
- approved system activity-result references accepted in own-human letters;
- terminal human cloud block/reconsider same-key replay;
- rejection of an unannotated outer transaction before cloud access;
- re-screening legacy shared-memory phrase notifications;
- rollback errors serialize no private canary text.

## Independent review disposition

- Fixed: tracked shared-memory text omitted from source authority (P1).
- Fixed: approved owner disclosure grant discarded (P2).
- Fixed: human cloud block/reconsider left permanently pending admission (P2).
- Additional verified fixes: unannotated transaction rejection, legacy notification
  screening, activity pending-recipient binding, opaque rollback error metadata.
- Ruling: arbitrary untracked paraphrases remain outside the deterministic source
  resolver; the cost is that these cannot be claimed as prevented. Requires JL's
  mandatory provenance/taint or product sharing-policy design.
- Ruling: actual cloud classifier accuracy and Vercel federation are unverified;
  no deployment or production-enforcement claim is made.
- Follow-up independent review of batching, source grants and upstream merge
  resolutions found no actionable P0/P1/P2 findings. Historical row volume still
  grows with data; the participant JSONB predicate has no new index. This is not a
  live latency or lock-contention measurement.
- No deferred cosmetic findings.

The first proposal full check exposed an existing own-view human-message behavior:
rooms without another recipient must remain local own-view writes. That regression
was corrected and the full suite rerun. No test was weakened to claim cloud safety.

## Applying checks

- git apply --check docs/safety/patches/model-armor-delivery.patch: passed.
- git diff against main for real services/contracts/OAuth/client/package/lock/env/
  Vitest shared configuration: empty.
- No schema/migration or Agent model change in the proposal.
- Real cloud: five opt-in cases skipped; Vercel federation smoke not run.
- Remote CI and protected ownership identity mapping still require JL; local
  checks are not a substitute for a green lead-owned integration PR.
