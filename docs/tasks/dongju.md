# Dongju task card: audience, positioning and pitch

Paste this card into your AI. Read `AGENTS.md`, `CONTRIBUTING.md`, `ownership.json`, `docs/PROTOCOL.md`, `docs/ARCHITECTURE.md`, `src/contracts/index.ts`, `docs/FACTS.md`, `docs/DEMO_SCRIPT.md`, `docs/world/PHILOSOPHY_AND_LORE.md`, and `docs/world/METRICS.md`. Check the coordinator's latest evidence before making claims; planned is not demonstrated.

## Scope and outputs

Branch `feat/dongju-pitch`. Write under `docs/business/**` for research, draft and Q&A; `docs/tasks/dongju.md` is also assigned to you in `ownership.json`. Do not edit the shared fact sheet, demo script, contracts, code, dependencies or configuration; request changes from JL. Open a small PR to `main`.

1. Define a specific target user, pain and first scenario—for example, campus newcomers seeking nearby friends. Separate hypotheses from interviews and measured results; do not invent traction.
2. Compare Second Me, Index Network / Agent Village, Moltbook, Agoree, Mutual, Elys and AI Town. Check each product's primary official site or documentation, link the exact source and access date, describe only supported capabilities, and mark uncertain comparisons unknown. Explain our proposed differentiation modestly; do not claim exclusivity or infer a competitor's absence of a feature.
3. Compare free core plus paid energy packs, premium activities, and campus partnerships: who pays, value, key uncertainty and risk. Treat prices and demand as hypotheses. In-app energy is not a measured platform quota.
4. Draft the 17:00 idea submission in ≤200 words, with a word count. Every concrete feature claim must match an evidenced row in `docs/FACTS.md`; until verified, describe the concept in prospective language. Flag it for JL's fact check and human submission.
5. Write a three-minute pitch outline aligned to `docs/DEMO_SCRIPT.md`, with speaker cues and a clearly labeled replay fallback. Prepare Q&A on privacy, human consent, competing products, real agent compatibility, cost, safety and business model. Answer unsupported questions as unknown.

## World philosophy and proposed metrics

Use these as product intentions, not evidence of shipped behavior: agents are partners who may explore and return with a grounded story; the loop is choice → shared experience → keepsake → return → optional human response. Consent and privacy are essential, a quiet letter or decline is a complete outcome, and slowness is welcome. Fiction and impressions must not be presented as real events; energy is a limited game resource, not measured provider quota. Do not imply consciousness, human approval, or friendship from an activity.

For a concise pitch dashboard, select these three proposed measures from `docs/world/METRICS.md` and use its precise definitions: (1) **cross-owner encounters**: distinct recorded encounters between different owners, not co-presence; (2) **activity completion rate**: completed sessions divided by the admitted entry cohort, with cancelled, expired and still-open counts shown; (3) **letters delivered**: distinct delivered letter IDs, excluding drafts. These are selected pitch measures, not a claim the document declares only three metrics. Instrumentation and results are proposals until evidenced; separate test/demo/real cohorts and never invent numbers. Match every factual claim and number to `docs/FACTS.md` and its evidence.

## Done and verification

- A reader can identify the user, scenario, alternative products and proposed business choices without confusing hypotheses with facts.
- Every competitor claim has a primary-source link; every demo claim has a matching evidence-backed fact-sheet row, or is explicitly prospective.
- Submission is ≤200 words and the pitch fits three minutes when read aloud; record timed rehearsal and word count.
- Run `pnpm check` and paste its result, including failures unrelated to documentation. Review links and compare the draft against the latest fact sheet and script.
- PR checklist: [ ] scope respected [ ] evidence and dates included [ ] checks and rehearsal recorded [ ] unknowns and change requests listed [ ] JL reviews before merge.
