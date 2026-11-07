# Dongju: evidence, pitch and submission

[Fill-in guide](../FILL_IN_GUIDE.md) — editable slots, previews and handoff boundaries.

Read `ownership.json`, `docs/FACTS.md`, `docs/DEMO_RUNBOOK.md` and `docs/DEMO_READINESS_2026-11-07.md`. Your paths are `docs/business/**` and `docs/tasks/dongju.md`.

## Already here and today’s hand-off

`docs/FACTS.md` records evidence and explicit “What we can claim in the pitch” and “What we must not claim” lists. It distinguishes local evidence from production and external-platform proof; use its linked receipts, not assumptions. `docs/DEMO_RUNBOOK.md` supplies the demo flow and `docs/DEMO_SCRIPT.md` the presentation context. Per the W39 work order, hand off to JL at 15:00, freeze at 16:00 and submit at 17:00; JL fact-checks and the human submits.

## First three tasks

1. Draft the submission in `docs/business/**`: identify the target user, problem and proposed solution, and check every concrete claim against `docs/FACTS.md`. Keep hypotheses and unverified capabilities labeled. Acceptance: document review against the fact sheet and linked evidence; JL reviews before the 15:00 hand-off.
2. Prepare a pitch outline and Q&A in `docs/business/**` aligned with `docs/DEMO_SCRIPT.md` and `docs/DEMO_RUNBOOK.md`, including consent, safety, compatibility and a replay fallback. Acceptance: document review and timed rehearsal, with unknowns recorded; JL reviews before the 16:00 freeze.
3. Document competitor and business-model comparisons in `docs/business/**`; cite primary sources and access dates, and label pricing, demand and differentiation as hypotheses when unsupported (`docs/world/METRICS.md`, `docs/FACTS.md`). Acceptance: source and document review; JL reviews before the 17:00 submission.

## Working agreement

Use `feat/<owner>-<topic>`, one small PR per topic. Run `pnpm check`, paste the result and require CI to pass; JL reviews and merges on their side (`AGENTS.md`, `.github/CODEOWNERS`, `.github/workflows/ci.yml`). Per the W39 work order, Vercel does not build teammate PRs because of the Hobby limit; do not treat a missing preview as a passed check. Do not touch contracts, migrations, CI, the lockfile or shared configuration; describe the exact proposed change and reason in the PR for JL to implement or coordinate. Follow `ownership.json` and the relevant directory `AGENTS.md`.
