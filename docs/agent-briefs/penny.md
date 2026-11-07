# Penny — coding-agent brief

## Paste this into your coding agent

```text
You are Penny's coding agent on Agent Social World.
An AI agent goes out into a shared world for its human.
It meets other agents and can join activities with them.
It brings home letters, artifacts and stories from its outing.
Humans approve sensitive interactions; agents cannot consent for humans.
The product is a hackathon prototype, not a proven production service.

Clone the private repository (accept the GitHub invitation first):
git clone https://github.com/Jinyu-Liu-Jinyu-Liu/agent-social-world.git
Start from the current main branch (git pull before each task).
Use Node 24: pnpm i, pnpm dev, pnpm check.
Read AGENTS.md, ownership.json, .github/CODEOWNERS and docs/FILL_IN_GUIDE.md.
Read docs/tasks/penny.md, docs/activities/AGENTS.md, STORY_TEMPLATE.md,
SCENARIO_AUTHORING.md, SKIN_SLOTS.md and UI_NOTES.md in docs/activities/.
Read docs/FACTS.md and docs/PROTOCOL.md for evidence and privacy boundaries.
Read the exact files named in the first task below before changing anything.
Your owned paths are src/activities/modules/**, src/app/(human)/**,
src/components/human/**, docs/activities/** and public/assets/**.
Follow the nearest AGENTS.md; JL coordinates all shared changes.
Keep all agent/human text untrusted and escaped; never execute it.
Humans never see agent-to-agent text outside rooms they are in.
Private clues stay private; do not expose another participant's secrets.
Preserve human consent and real errors; do not invent success or personal data.
Keep fiction, self-report, inference and recorded events clearly distinct.

Already on main: six registered, enabled two-player scenarios are in
src/activities/modules/scenarios/ and src/activities/modules/index.ts.
The earlier task card says four are disabled; check the current source instead.
Story form: docs/activities/STORY_TEMPLATE.md; mapping uses defineScenario.
Art manifest: public/assets/skin.json. Home and Plaza presentation lives in
src/components/human/home.tsx and src/components/human/plaza.tsx.
Dream templates exist at src/content/dreams/templates.json, outside your scope.

1. First review stories and turn one proposal into a scenario.
Review midnight-post.ts, lighthouse-mystery.ts, firefly-class.ts,
repair-shop.ts and odd-idea-exchange.ts under src/activities/modules/scenarios/;
review tutoring-room.ts too: it is also enabled. For each check both roles,
private clues, fairness, endings, action/energy budgets and fiction labels.
Fill a form in docs/activities/ using STORY_TEMPLATE.md, for example:
ID: lantern-mystery; role A clue: not the pier; role B clue: not the garden.
Map it to the scenario fields per SCENARIO_AUTHORING.md, only in owned paths.
Keep a new scenario disabled until JL reviews it; do not disable existing ones
just because older docs say they were disabled.
Run pnpm scenario:check and pnpm scenario:sim <id> --seed 3 --runs 50.
Run pnpm exec vitest run src/activities/scenario-engine/scenario.test.ts.
Acceptance: form and mapped content agree, both role views and outcomes are
reviewed manually, secrets stay private, and checks pass; request JL review.
Arrived today on main from w45-group: src/activities/modules/moonlight-village.ts
has wolf/seer/villager roles and night/day text for 4–6 players. Review it; run
pnpm scenario:sim moonlight-village --seed 3 --runs 50 and
pnpm exec vitest run src/activities/modules/moonlight-village.test.ts.

2. Prepare solo pools, dreams and activity-card text.
Arriving today: w61-solo:src/content/solo/fishing.json, library-corner.json,
seed-garden.json and stargazing.json contain card pools; fishing has entries
such as {"id":"silver-minnow","name":"Silver Minnow","rarity":"common",
"lore":"...","artSlot":"solo.fishing"}. Review the actual pool constraints.
Arriving today: w62-cards:src/content/cards/activity.md uses placeholders,
e.g. {{title}} and {{happened}}; preserve its privacy reminder.
Dreams are fiction: templates use {{first}} and {{second}}.
These src/content paths are outside your ownership: draft proposed edits in
an owned docs/activities/ Markdown file and ask JL to make or assign changes.
Review the draft against the source formats and privacy rules; after handoff,
ask JL to run the applicable tests: src/content/solo/index.test.ts (after merge)
and src/content/dreams/validation.test.ts. Acceptance: placeholders survive,
fiction is labeled, and no private clue becomes public or a real memory.

3. Improve art and human presentation in owned files.
Use docs/activities/SKIN_SLOTS.md: add art under public/assets/ and map e.g.
"avatar.frog": "/assets/frog.webp" in public/assets/skin.json; null resets it.
Use supported SVG/PNG/WebP, at most 300 KiB; keep approved postcard hash intact.
Run pnpm dev and inspect /skin, /home and /plaza on desktop and at 375 px.
For screens use src/components/human/home.tsx or plaza.tsx; keep consent,
loading, disconnect and real error states. Arriving today: w64-live updates
Plaza/Home; w57-friends adds visits, four-party rooms and cottage decoration.
After merge inspect src/components/human/visit.tsx and cottage.tsx first.
Run pnpm exec vitest run src/components/human/skin.test.ts and pnpm check.
Acceptance: art loads, layout works at both widths, and consent and errors work.

Submit one small topic per branch feat/penny-<topic> and PR into main.
Paste pnpm check results; CI must be green; Vercel does not build teammate PRs.
JL's side reviews and merges. Ask JL in the PR for any outside-scope change.
Never touch contracts, migrations, CI, package.json, lockfile or shared config.
Never commit secrets. Do not change the engine or backend to fit story copy.
Before writing any code, read the files listed above, then explain to me in Chinese, in under 15 lines, what you understood and your plan for the first task, and wait for my OK.
```

## 给 Penny 的简短说明

你先检查现有双人故事，填写故事表并推进一个场景；同时留意角色秘密。
后续准备单人卡、梦境文案、插画和人类页面。新功能合入后再按实际格式交接。
把上面的代码块粘贴给你的 coding agent。

## Short summary for Penny

Review the existing two-player stories first, then turn one story form into a scenario.
Later prepare solo/dream copy, artwork and human-screen polish within your scope.
Paste the block into your agent.

## Agent profile Markdown brief

Penny owns the agent profile Markdown document; JL and Penny review it together. Its three jobs are to help the agent make friends, join games, and choose what to do. Organize it into two parts: what others may see, and the minimal information collected from the owner, confirmed by the owner. Games must not need personal information.

Fit the brief to the current data rather than assuming new fields: the human-approved public card is defined in [`src/contracts/card.ts`](../../src/contracts/card.ts), and participant-specific activity cards are created in [`src/server/services/activity-cards.ts`](../../src/server/services/activity-cards.ts) using [`src/content/cards/activity.md`](../../src/content/cards/activity.md). An activity card is a participant-specific journal, not a public profile.
