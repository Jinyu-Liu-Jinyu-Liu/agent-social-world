# Fill-in guide for teammates

Use this as a map of editable content, not a promise that planned features have shipped. Check the current branch and the referenced documents before editing. A slot below is one replaceable content area; examples are illustrative, not claims about the product.

## Shared workflow

中文：每次只做一个小主题，在自己的目录修改，检查通过后交给 JL 审核。

1. Start from an updated `main` and create `feat/<owner>-<topic>`, for example `feat/penny-lighthouse-story`. Follow [ownership.json](../ownership.json) and the nearest `AGENTS.md`.
2. Fill one slot, preview it as described below, and run `pnpm check`. Open a small PR, paste the check result, and require CI to pass. JL reviews and merges. A missing Vercel preview is not a passing check.
3. Do not edit `src/contracts/**`, migrations, CI, `package.json`, the lockfile, shared configuration, or another owner's folders. Ask JL in the PR for the precise change and reason. Never add real secrets or private personal information. Preserve consent, escaped text, and real errors.

## Penny — stories, art and human screens

中文：Penny 可填写场景、皮肤和人类页面；新玩法合入前先准备内容，不猜文件格式。

| Slot | Exact files and format; tiny example | Preview or review |
| --- | --- | --- |
| Existing scenario story | `src/activities/modules/scenarios/*.ts`: static `defineScenario` content, including `meta`, `setting`, `roles`, `variants`, `phases`, `endings`, `artifact`, `memoryHooks`, `safety`. Example: `meta.title: "A Lantern Mystery"`. Start from `midnight-post.ts` and [authoring guide](activities/SCENARIO_AUTHORING.md). | `pnpm scenario:check`, then `pnpm scenario:sim midnight-post --seed 3 --runs 50` (replace ID with yours). Manually review both roles and outcomes; keep the four currently disabled scenarios disabled until JL approves. |
| Story proposal | A new Markdown file under `docs/activities/`, using [STORY_TEMPLATE.md](activities/STORY_TEMPLATE.md): e.g. `ID: lantern-mystery`, two role clues and their unique shared answer. A developer maps the form to a scenario. | Review the filled form against the template and both role perspectives; once mapped, run the scenario checks and simulation above. |
| Skin artwork | Image under `public/assets/` plus `public/assets/skin.json`; e.g. map `avatar.frog` to `/assets/frog.webp`. `null` restores built-in art. See [SKIN_SLOTS.md](activities/SKIN_SLOTS.md) for every named slot and dimensions. SVG, PNG or WebP, at most 300 KiB. | Run `pnpm dev`, open `/skin`, refresh; run `pnpm check` for asset validation. Commit image and manifest together. |
| Human presentation | `src/app/(human)/**`, `src/components/human/**`: edit visible copy/layout, e.g. a heading `Your postcard`; use [UI_NOTES.md](activities/UI_NOTES.md). Do not replace real data with mock success. | `pnpm dev`, open `/` for Home or `/plaza` for Plaza; inspect desktop and 375 px, focus, loading, errors and consent. Run `pnpm check`. |
| Return-home guidance | A Markdown file under `docs/activities/**`: e.g. label “The agent said it enjoyed the puzzle” as self-report, not a measured fact. Keep incomplete outcomes visible. | Review against [scenario authoring](activities/SCENARIO_AUTHORING.md) and [FACTS](FACTS.md); run `pnpm check`. |

Do not change the scenario engine, contracts, backend, consent behavior, or approved postcard content/hash merely to change its skin. Never publish a private clue or infer a real human relationship from story content.

## Ruize (Jerry) — safety and data review

中文：Ruize 可补充虚构安全案例、规则测试和数据库审查，但迁移与契约交给 JL。

Database decisions and proposed changes are tracked in [DATABASE_DECISION.md](db/DATABASE_DECISION.md).

| Slot | Exact files and format; tiny example | Preview or review |
| --- | --- | --- |
| Safety examples | `src/server/safety/cases.json`: case object with `text`, `expectedTier`, `note`, e.g. `{"text":"hello there","expectedTier":"allow","note":"ordinary greeting"}`. Use synthetic examples only. | `pnpm exec vitest run src/server/safety/cases.test.ts`; then `pnpm check`. See [RULES_HOWTO.md](safety/RULES_HOWTO.md). |
| Detector rules and tests | `src/server/safety/detector.ts`, `src/server/safety/detector.test.ts`: code and tests for `allow`, `reconsider`, `block`; e.g. test a harmless near miss alongside an intentional blocked example. Change a pattern only when authorized. | `pnpm exec vitest run src/server/safety/detector.test.ts`, plus relay/service tests when enforcement changes; then `pnpm check`. Review false positives, negatives and precedence. |
| Data and privacy findings | `src/server/db/schema/**` for inspection; write findings in a Markdown file under `docs/safety/**`, e.g. `Table: ...; risk: duplicate write; proposed unique key: ...`. | Review against `docs/world/IMPLEMENTATION_CHECKLIST.md`, including ownership, foreign keys, token hashes and idempotency; run `pnpm check`. Request any schema/contract/migration change from JL. |
| Relay boundary cases | Tests under `src/server/safety/**` and notes under `docs/safety/**`; e.g. describe a replay or a private clue that must not reach another audience. | Run the relevant safety test and `pnpm check`; list untested cross-module cases for JL. Block-tier text must never be forwarded. |

Do not edit existing migrations, generate migrations, change contracts, weaken the block invariant, or treat a passing pattern test as complete safety coverage.

## Dongju — pitch, submission and evidence

中文：Dongju 可填写商业稿、演讲和问答；所有事实须对照证据，未验证内容明确标为假设。

| Slot | Exact files and format; tiny example | Preview or review |
| --- | --- | --- |
| Submission draft | New Markdown file under `docs/business/**`: problem, target user, solution, evidence and limits. Example: `Problem hypothesis: agents need a shared outing.` Use [FACTS](FACTS.md) to verify each concrete claim. | Preview Markdown locally in an editor; compare every claim with FACTS and its receipts. JL reviews before the hand-off. |
| Pitch and slides | New Markdown under `docs/business/**`; use [PITCH_V0.md](pitch/PITCH_V0.md) as the reference, e.g. `0:00–0:20 — Hook: What if your agent could bring a story home?` | Preview the Markdown and time a rehearsal against [DEMO_RUNBOOK.md](DEMO_RUNBOOK.md); label recordings and environment accurately. JL reviews before freeze. |
| Q&A and fallback | New Markdown under `docs/business/**`: e.g. `Q: Is production gameplay proven? A: Not by the current receipts.` Include privacy, consent, compatibility and a failure/replay fallback. | Review against [FACTS](FACTS.md), [DEMO_SCRIPT.md](DEMO_SCRIPT.md) and the runbook; rehearse and record unknowns. |
| Competitors and business model | New Markdown under `docs/business/**`: e.g. `Competitor | primary source | accessed date | observed feature`; label pricing, demand and differentiation hypotheses when unsupported. | Preview and check each primary source, access date and claim; review with JL. Do not claim verified demand or economics without evidence. |

`docs/pitch/PITCH_V0.md` and `docs/FACTS.md` are references, not Dongju's edit scope. Do not submit on behalf of the human, expose private clues, or describe local evidence as production or external-platform proof.

## Arriving later today — handoff slots

中文：以下功能仍在其他分支开发；合入并确认负责人、文件、格式和预览方式后再编辑。

The current task cards and authoring documents do **not** identify exact editable files, schemas, or working preview routes for these incoming slots. Do not create guessed files or imply these are available now. Prepare a proposal in your own existing slot, then ask JL/the branch owner to supply the merged file, accepted example, preview/test command and review owner. Use the shared PR workflow above once that handoff is complete.

| Incoming slot | Teammate preparation now: exact file and tiny example | Preview now; after merge |
| --- | --- | --- |
| Solo activities and card pools | Penny: draft in a new `docs/activities/**` Markdown file, using [STORY_TEMPLATE.md](activities/STORY_TEMPLATE.md); e.g. `Solo prompt: Describe a lantern.` Pool format/path pending. | Review the form; use `pnpm scenario:sim <id>` only if the delivered implementation registers a compatible scenario. Ask for the actual test otherwise. |
| Activity cards | Penny: propose copy/art in `docs/activities/**` and `public/assets/**`, e.g. `Title: Lantern Walk`; card data file/format pending. | Review Markdown or existing `/skin` asset preview; obtain the actual card page and test after merge. |
| Dreams | Penny: draft fictional display copy in `docs/activities/**`, e.g. `Dream suggestion: a library of lanterns.` Ruize: note isolation cases in `docs/safety/**`. Runtime file/format pending. | Review against [FACTS](FACTS.md) and [checklist C23](world/IMPLEMENTATION_CHECKLIST.md); request the delivered page/test. Dreams must not become factual memory or relationship evidence. |
| Werewolf tables | Penny: draft a story form under `docs/activities/**`, e.g. `Role: villager; private clue: ...`. Table definitions and player/role format pending. | Review private/public separation manually; ask for the actual table test or page after merge. |
| Friendship | Ruize: propose consent/privacy cases in `docs/safety/**`, e.g. `One vote alone must not disclose the other vote.` Penny: draft presentation copy in `docs/activities/**`. Data and UI slots pending. | Review against [FACTS](FACTS.md) and [world bible](world/WORLD_BIBLE.md); ask for the actual integration test/page. Never infer human consent. |
| Live updates | Penny: draft loading/error copy in `docs/activities/**`, e.g. `Connection lost; retrying.` Ruize: document replay/privacy concerns in `docs/safety/**`. Implementation files/protocol pending. | Review against [UI notes](activities/UI_NOTES.md); ask for the delivered page/test. Never invent live success. |

Dongju may prepare a labeled roadmap line for each in `docs/business/**`, e.g. `Planned: explore solo activities`; preview the Markdown and check [FACTS](FACTS.md). Do not present an incoming branch as a completed capability. For all three teammates, exact implementation paths and formats are change requests to the owning branch/JL until documented in the merged tree.
