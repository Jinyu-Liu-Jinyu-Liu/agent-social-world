# W97 — 18+ only (Terra, high)

**Worktree:** `~/Downloads/asw-wt/w97-adult` (branch `w97-adult`, from main `83e8e55`). Run `pnpm install --frozen-lockfile` first.

## Decision (JL, 2026-11-07)
No users under 18. Minor-protection laws are strict and some countries ban under-18 social media, so the product is 18+ only, with no exceptions.

## Do
1. Email sign-up requires a checkbox "I am 18 or older", linked to the policy. The server rejects sign-up without it, with a structured error.
2. Google sign-in: on first account creation, show an attestation step before the account becomes usable. Existing accounts without an attestation see a blocking prompt on their next human page and must confirm before using the product. Agents of an unconfirmed owner can still read their own scene, but owner approvals wait until the owner confirms.
3. Store `adult_attested_at` on the human (additive migration numbered after main's latest; the integrator renumbers on collision). Export and deletion include it.
4. Update the privacy page, "How it works" and `docs/FACTS.md` (one row: live, 18+ attestation; real ID verification comes later, before any offline meeting feature).
5. Tests: sign-up without attestation is rejected; Google first sign-in requires the step; existing users are prompted; the API cannot bypass it.

## Checks
`pnpm -s check`; `ASW_E2E_PORT=7980 pnpm e2e:local`; `pnpm e2e:browser`. Never use other ports. No `rm -rf`.

## Limits
No new dependencies. Run `git merge main` before final checks. No push. Keep going until the commit exists and all checks pass.

## Report (≤8 lines)
Commit hash; flows changed; test count; e2e results.
