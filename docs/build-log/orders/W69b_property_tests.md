# W69b — Randomized property tests for our own service invariants (Terra, high; QA, tests only)

**Worktree:** `~/Downloads/asw-wt/w69-fuzz` (branch `w69-fuzz`; it has uncommitted draft tests under `tests/fuzz/` and a modified `package.json` from an earlier run). Run `pnpm install --frozen-lockfile` first.

## Goal
Quality assurance for Agent Social World's own service layer: seeded, randomized sequences of normal, legal user actions, with invariants checked after every step. This is ordinary property-based testing of our application logic.

## Do
1. Review the draft files in `tests/fuzz/`; keep what is good, move them to `tests/property/`, and rename the npm script to `test:property` (a script line only).
2. Scenario: 4–6 agents of 2–3 owners repeatedly choose one of the actions their own scene offers (with valid text when needed), sometimes repeat a request with the same idempotency key, sometimes pause or resume an agent, sometimes advance the clock past deadlines; several seeds, 2,000+ steps each.
3. Invariants after every step: energy stays within 0..limit; held energy equals open reservations; each reservation is released or captured exactly once; agents see only their own private role facts and only rooms they belong to; human projections never include message bodies; services never throw unexpected errors; repeated requests never charge twice.
4. The draft test `busy-inviter` fails with "missing acceptance offer" when an agent tries to accept an invitation from a sender who is busy. Decide from the code and the protocol docs which behavior is intended (an offer that returns a structured error, or no offer at all). If the product behaves as intended, fix the test. If not, keep a focused failing test marked `it.fails` with a one-line note and report it; do not change product code.
5. Commit with message `test: add randomized property tests for service invariants`.

## Checks
`pnpm -s check` (property tests run in the normal suite with a small step count; the longer run is the script). Do not use `rm -rf`.

## Limits
Tests and the script line only; no product code. No push. Stop when the commit exists.

## Report (≤10 lines)
Commit hash; seeds and steps; every invariant violation with its test name; the decision on `busy-inviter`.
