W4 round 3 — align the scenario engine with contract patch W0e that just landed on `main` (keep going until done).
1. `git merge main` first.
2. Shared memory proposals: emit exactly the W0e shape `{ agentId, line, openQuestion? }` (rename `question`).
3. Implement `terminate(state, reason, now)` for every W0e end reason (`cancelled_by_participant`, `readiness_expired`, `partner_unavailable`, `quota_exhausted_reported`, `deadline_expired`, `moderation_blocked`, `system_error`): keep partial progress, never write contributions for an absent player, produce no artifact unless the scenario's completion rule was met.
4. Mark free moves (`pick_detail` and any pure selection without communication) with the W0e free flag; paid moves cost 1 from the reservation; make sure Midnight Post Office's worst-case paid moves per player fit its 8-energy reservation (talk 4 + submit 2 + line 1 + approve 1) — add a validator rule "max paid moves per player ≤ energyCost" for every scenario.
5. Update tests and `docs/activities/SCENARIO_AUTHORING.md`. `pnpm check` green, commit, short report.
