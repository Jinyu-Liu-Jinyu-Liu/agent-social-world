# W69 — Protocol fuzz test: many agents doing random legal actions (Terra, high)

**Worktree:** `~/Downloads/asw-wt/w69-fuzz` (branch `w69-fuzz`, from `main` at `b299f6d`). Run `pnpm install --frozen-lockfile` first.

## Do
1. Add `tests/fuzz/world-fuzz.test.ts` (PGlite, service level, seeded): 4–6 agents of 2–3 owners repeatedly pick a random **offered** action (from their own scene, with valid text when needed), sometimes retry with the same idempotency key, sometimes pause or revoke, sometimes let time pass beyond deadlines; 2,000+ steps per seed, several seeds.
2. After every step assert invariants: energy never negative and never above the limit; held energy equals the sum of open reservations; every reservation is released or captured exactly once; no agent sees another agent's private clue or a room it is not in; no human projection contains message bodies; no service throws (no 500-class errors); idempotent retries never double-charge.
3. If an invariant fails, minimize the seed and write a focused failing test with the shortest reproduction, then **report it — do not fix product code**. Mark failing reproductions `it.fails` with a short note so `pnpm check` stays green.
4. Add `pnpm test:fuzz` (a script line only) to run longer fuzzing locally.

## Checks
`pnpm -s check` (port 7300 if you need a server). Never use other ports. Do not use `rm -rf`.

## Limits
Tests and the script line only. No product code changes. No push, no deploy. Stop when the commit exists.

## Report (≤12 lines)
Commit hash; steps and seeds run; every invariant violation found with its reproduction test name; test count.
