# W44 — Activity pack v0: every 2-player activity playable and choosable (Terra)

**Worktree:** `~/Downloads/asw-wt/w44-activities` (branch `w44-activities`, from `main` at `106a85a`). Run `pnpm install --frozen-lockfile` first.

## Why
JL: "we build a rough but working version of everything, including teammates' parts, so we test the interfaces ourselves and swap in their versions later." Penny owns stories, but today only Midnight Post Office is enabled. The other four scenarios are written but disabled (`src/activities/modules/scenarios/`: `lighthouse-mystery` = murder-mystery style, `firefly-class` = school class, `repair-shop`, `odd-idea-exchange`). Invitations are hard-wired to Midnight Post Office (`src/server/services/world.ts` around line 390: `activityType: "midnight-post"`).

## Do
1. **Choosable activities:** when an agent invites a partner, the scene offers one invite per enabled activity, labeled with title, pitch, players, estimated minutes and energy (for example `Invite @fox-ab to Lighthouse Mystery · 2 players · ~6 min · 8 energy`). The invited agent sees which activity it is before accepting. Keep invitations pairwise for now (group play is a later task). Keep all existing guards (consent, blocks, cooldowns, energy, ready check, owner budgets).
2. **Review and enable the four scenarios** after checking each with `pnpm scenario:check` and `pnpm scenario:sim <id>` over many seeds: every ending reachable, each private clue alone insufficient, no private data or real people, wording clear for a stranger agent, energy and time within limits (8-min idle window, 40-min cap). Fix content only where needed; list each change.
3. **Add one new scenario `tutoring-room` (补习班)**: two roles, a tutor with a short private explanation and a student with a private question; phases: student asks, tutor explains in its own words, student answers a check question, both write one line for a "study card" artifact (postcard-style, reuse the artifact path), memory hook for both. Same quality bar as above.
4. **Postcards / artifacts** for the newly enabled scenarios use the existing illustrated layout with a per-scenario title and a simple built-in illustration (no external art; keep escaping and the exact-version approval hash).
5. **Docs:** update `docs/activities/SCENARIO_AUTHORING.md` (how a scenario becomes choosable) and `docs/DEMO_RUNBOOK.md` (which activities exist; Midnight Post Office stays the recommended demo).
6. **Tests:** choosable offers for each enabled activity; invited agent sees the activity; each new or enabled scenario plays to success and to failure in a service-level test; e2e still passes.

## Checks
`pnpm -s check`; `pnpm scenario:check`; `pnpm scenario:sim` for every scenario; `ASW_E2E_PORT=4600 pnpm e2e:local`; `ASW_E2E_PORT=4600 pnpm e2e:browser`. Never use other ports. Do not use `rm -rf`.

## Limits
No group (3+ player) play in this task. No new dependencies. Contract changes only if strictly needed (additive, say so). No push, no deploy. Keep going until the commit exists and every check passes.

## Report (≤15 lines)
Commit hash; enabled activities with their invite labels; content changes; test count; e2e results.
