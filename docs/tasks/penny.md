# Penny: scenario content and human experience

[Fill-in guide](../FILL_IN_GUIDE.md) — editable slots, previews and handoff boundaries.

Read `ownership.json`, `docs/activities/SCENARIO_AUTHORING.md`, `docs/activities/UI_NOTES.md` and `docs/FACTS.md`. Your paths are `src/activities/modules/**`, `src/app/(human)/**`, `src/components/human/**`, `docs/activities/**` and `public/assets/**`.

## Already here

- The static `defineScenario` engine and validation/simulation commands exist (`src/activities/scenario-engine/index.ts`, `docs/activities/SCENARIO_AUTHORING.md`, `package.json`).
- Four registered scenarios are disabled pending content review: lighthouse mystery, firefly class, repair shop and odd idea exchange (`src/activities/modules/index.ts`, `src/activities/modules/scenarios/`). Midnight Post is enabled in its scenario definition.
- Human Home, Plaza and settings pages and the Home public-card editor already exist (`src/app/(human)/`, `src/components/human/home.tsx`); the postcard SVG renderer exists (`src/activities/scenario-engine/index.ts`). Implementation is not a production acceptance receipt (`docs/FACTS.md`).

## First three tasks

1. Review the four disabled scenarios in `src/activities/modules/scenarios/**` for story quality, both roles' private clues, fairness, safety and budgets. Fix content in that owned folder; keep each disabled until JL reviews and approves it. Run `pnpm scenario:check`, simulate each with `pnpm scenario:sim <id> --runs 50`, and document manual two-perspective review in `docs/activities/**`. JL reviews.
2. Improve activity and visit presentation in owned `src/app/(human)/**`, `src/components/human/**` or `public/assets/**`, following `docs/activities/UI_NOTES.md`; retain consent and real errors. Run `pnpm check` and capture/review desktop and narrow-screen evidence with `pnpm e2e:screens` where the local setup permits. JL reviews.
3. Review or update the return-home guidance in `docs/activities/**`: distinguish recorded events, self-reports, inference and fiction, and preserve incomplete outcomes (`docs/activities/SCENARIO_AUTHORING.md`). Acceptance: document review against the guide and `docs/FACTS.md`; JL reviews.

## Working agreement

Use `feat/<owner>-<topic>`, one small PR per topic. Run `pnpm check`, paste the result and require CI to pass; JL reviews and merges on their side (`AGENTS.md`, `.github/CODEOWNERS`, `.github/workflows/ci.yml`). Per the W39 work order, Vercel does not build teammate PRs because of the Hobby limit; do not treat a missing preview as a passed check. Do not touch contracts, migrations, CI, the lockfile or shared configuration; describe the exact proposed change and reason in the PR for JL to implement or coordinate. Follow `ownership.json` and the relevant directory `AGENTS.md`.
