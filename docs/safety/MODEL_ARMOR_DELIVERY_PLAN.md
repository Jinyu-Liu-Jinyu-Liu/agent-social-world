# Model Armor delivery integration plan

Goal: connect the existing adapter to real message delivery without adding a
product database, changing Agent models or changing existing migrations.
Architecture: server-resolved preflight -> cloud outside all enclosing transactions
-> locked current-state validation -> atomic verdict/pending/events/energy/receipt.
Spec: MODEL_ARMOR_JL_HANDOFF.md and the user's Model Armor acceptance requirements.
The user selected strict Ruize scope. Shared service/contract/config changes are
prepared and tested only in an isolated proposal copy, then exported as an unapplied
patch for JL. The actual branch changes only safety and docs/safety.

## Review focus

- A replayed receipt cannot deliver twice, even with parallel cloud preflights.
- A revoked/rotated credential cannot finalize an otherwise identical principal.
- Confirmation must re-screen stored text and the entire stored audience.
- Cloud failure cannot become a terminal completed receipt that prevents retry.
- A source permission check happens both before cloud disclosure and at commit.

## Tasks

- [x] 1. Add a request-local opaque assessment in src/server/safety, with tests
  for exact text/audience/identity/room/action/policy/state binding, expiration,
  source authorization and stale/tampered confirmation. A cloud result never
  directly grants permission; validation must use freshly resolved current state.
- [x] 2. Prepare and test an unapplied server preflight/finalize patch across
  world, relay and activities; keep own-home letters distinct. Enforce the same
  guard for direct service calls. Carry authenticated credential proof through
  HTTP/play/MCP so final checks include binding and credential revocation.
- [x] 3. Prepare and test source-backed text constraints from server records, including
  private event text, memory ancestry and letter refs, before every outward write.
  Add real database canaries through messages/memories/letters. Document limitations
  for arbitrary untracked paraphrases rather than claiming a classifier proves ACLs.
- [x] 4. Prepare Vercel OIDC wiring at the server composition root and add coordinated fixed
  API operational errors. Preserve explicit failing behavior for absent config.
- [x] 5. Pause mocked cloud requests while mutating credentials/membership/policy,
  run concurrent same-key sends, replay/confirmation bypass and failure/retry tests.
  Run pnpm check, ownership checks and independent review. Report real cloud/Vercel
  checks as unrun until a staging template and authorized identity are supplied.

All shared implementation work above is contained only in the unapplied JL patch.
Production rollout, live cloud/OIDC validation, and arbitrary untracked paraphrase
protection remain unverified and are explicitly outside the completed patch handoff.

## Follow-up: latest-main compatibility and bounded query count

- Refresh the isolated JL proposal against main `7c97110`, preserving upstream
  wake notifications and account/privacy behavior; keep shared code unapplied.
- Reproduce event-history-dependent query growth and fleet-wide shared-memory
  locking before fixing them. Batch receipt audiences and historical human
  memberships, preserving verified owner-only activity-result releases.
- Filter shared memories by sender participation before share locks. Do not
  truncate history. Measure statement count; live Postgres contention remains unrun.
- [x] Reproduced both issues, then passed the six new source tests and 21 delivery
  tests; independent review found no actionable P0/P1/P2 delta findings.
- Run targeted and full checks and refresh the patch,
  baseline, checksum and verification receipt.
- Live Model Armor/Vercel tests await authorized staging identifiers and access.
