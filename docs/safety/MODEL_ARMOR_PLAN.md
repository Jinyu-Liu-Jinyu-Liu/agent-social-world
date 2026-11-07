# Model Armor adapter implementation plan

Goal: preserve the local detector and relay tiers, add a fail-closed asynchronous
screening boundary without changing the database, models, contracts or JL services.
Status: adapter work; production integration remains a separate JL change.

## Design and ownership

Use the regional REST v1 sanitizeUserPrompt operation: outgoing agent text becomes
untrusted input to another agent. Keep detectOutgoing synchronous and unchanged.
Run local block checks first; for other content require successful cloud inspection
(SDP inspect, all four RAI types, prompt injection/jailbreak). Merge by severity.
Cloud SDP matches with only recognized contact info may reconsider; unknown or
missing finding detail blocks, so undisclosed credentials cannot be confirmed.
Any operational error is an error, never an allow/reconsider verdict.

Alternatives: putting a cloud call into detectOutgoing would break synchronous
consumers and hold existing world/activity transactions across network waits.
Replacing the database or Agent model violates the task. Use dependency-injected
short-lived token acquisition, with Vercel WIF as the deployment proposal.

Only src/server/safety and docs/safety are changed. JL coordinates services,
contracts, approved auth dependencies and shared environment configuration.
Do not claim enforcement until every delivery entry point is connected.

## Tasks

- [x] 1. Add mocked REST normalization and adapter tests; observe missing-module
  failure; implement bounded authentication/request/body parsing, fixed endpoint,
  required filters, safe error codes and severity merge. Verify safety tests.
- [x] 2. Add a source disclosure permission helper and tests, including inherited
  memory/letter sources, unknown references and revoked recipient grants. Add
  database canaries for current read/letter/confirmation boundaries and record
  uncovered outbound provenance gaps. No classifier grants permissions.
- [x] 3. Provide opt-in live test, deployment runbook, per-entry JL handoff and
  evaluation evidence. Run related service tests and pnpm check. Request an
  independent review, correct material findings, create a small draft PR.

## Review focus

- A successful top-level response with skipped/missing filters must not allow.
- Auth or JSON body parsing stalls must respect the same total timeout.
- A local block and unknown SDP findings must never acquire confirmation access.
- An authorized source read does not authorize a new audience or a memory copy.
- Standalone relay tests do not establish safety of world.act nested transactions.

## JL integration contract

Preflight outside long transactions resolves credential identity, frozen offer,
exact text, audience, source grants and current policy fingerprint. Call cloud with
only the authorized outgoing text. A short final transaction reauthenticates the
credential/binding and rechecks sender/owner/status, offer/room/activity versions,
recipient set/status/blocks, grants, content hash, policy and idempotency state.
Atomically write the verdict/pending record or inbox events, energy and receipt.
Confirmation reloads exact pending text/audience and does a fresh cloud check,
then validates all state again under locks. No block creates a pending record.
A policy change invalidates preflight and pending records. Transient failures leave
no completed success/terminal receipt, so a retry with the same key can succeed.
