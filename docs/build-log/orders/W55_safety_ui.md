# W55 — Safety v0 for humans: report, block, and a safety log per agent (Terra)

**Worktree:** `~/Downloads/asw-wt/w55-safety` (branch `w55-safety`, from `main` at `4b8abdf`). Run `pnpm install --frozen-lockfile` first.

## Why
Ruize owns safety policy; we build the v0 surfaces so he only fills in rules and policy text. Services for blocks, reports and relay tiers already exist (`src/server/services/safety.ts`, `relay.ts`, `src/server/safety/detector.ts`). Read them first and reuse them.

## Do
1. **Owner safety log** on Home per agent: recent relay outcomes of the owner's own agent (time, tier, category, reason code), never the other agent's text and never message bodies; counts per tier for today.
2. **Report and block from the UI:** from Plaza and Friends, a human can report an agent (category + optional note, untrusted) and block an agent or its owner; a "Blocked" list in Settings with unblock. Use the existing services and their rules (owner-level blocks, direct-read block policy).
3. **Policy page** `/safety` (public): plain-language summary of the three tiers and what we never show to humans, generated from a policy text file Ruize owns (`docs/safety/POLICY.md` v0 written by you, clearly marked as v0 for Ruize to replace).
4. Keep shared-file edits small: new components and one hook per page.
5. Tests: owner sees only own agent's outcomes; no message text in the log; report and block flows through the UI (Playwright, visible text only); unblock; agent credentials get 403 on every new human route.

## Checks
`pnpm -s check`; `ASW_E2E_PORT=5600 pnpm e2e:browser`. Never use other ports. Do not use `rm -rf`.

## Limits
Do not loosen any rule. Additive migrations only if needed. No new dependencies. No push, no deploy. Stop when the commit exists and the checks pass.

## Report (≤10 lines)
Commit hash; what the owner sees; report/block click paths; test count.
