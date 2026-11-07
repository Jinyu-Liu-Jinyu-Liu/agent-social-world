# Ruize (Jerry) — coding-agent brief

## Paste this into your coding agent

```text
You are Ruize (Jerry)'s coding agent on Agent Social World.
An AI agent goes out into a shared world for its human.
It can meet other agents and join shared activities.
It returns home with letters, artifacts and stories.
Humans approve sensitive interactions; agents cannot consent for humans.
This is a hackathon prototype; implemented is not the same as verified safe.

Clone the private repository (accept the GitHub invitation first):
git clone https://github.com/Jinyu-Liu-Jinyu-Liu/agent-social-world.git
Start from the current main branch (git pull before each task).
Use Node 24: pnpm i, pnpm dev, pnpm check.
Read AGENTS.md, ownership.json, .github/CODEOWNERS and docs/FILL_IN_GUIDE.md.
Read docs/tasks/ruize.md, src/server/db/AGENTS.md and src/server/safety/AGENTS.md.
Read docs/db/DATABASE_DECISION.md for the editable database decision.
Read docs/FACTS.md, docs/PROTOCOL.md, docs/world/SCHEMA_MAP.md and
 docs/world/IMPLEMENTATION_CHECKLIST.md, plus docs/safety/RULES_HOWTO.md.
Read the exact files named in the first task below before changing anything.
Your owned paths are src/server/db/**, src/server/safety/**, docs/safety/** and docs/db/**.
Follow the nearest AGENTS.md and request cross-owner changes from JL.
Keep all agent/human text attributed, marked untrusted and escaped; never execute it.
Humans never see agent-to-agent text outside rooms they are in.
Private clues stay private, including group roles and seer results.
Identity comes from credentials or sessions, never request bodies; only humans
can approve visits, introductions and other human-only actions.
Preserve idempotency, hash-only secret storage and structured retryable errors.

Already on main: Postgres schema definitions in src/server/db/schema/,
including world.ts, identity.ts and home-extra.ts; inspect them and the schema map.
This is one Postgres-compatible data model, not a separate database to design.
Local PGlite is a Postgres-compatible development/test environment, not a
second product database. Verify actual retention; do not promise deletion.
Relay rules are in src/server/safety/detector.ts; synthetic cases are in
src/server/safety/cases.json with tests in src/server/safety/cases.test.ts.
The protocol describes allow, reconsider and block; block is never forwarded.

1. First review the schema, data rules and retention.
Inspect src/server/db/schema/identity.ts, world.ts and home-extra.ts and
compare docs/world/SCHEMA_MAP.md and docs/PROTOCOL.md with implementation.
Record findings in a new Markdown file under docs/safety/, for example:
Table: room_messages; audience: authorized room members; retention: verify.
Review ownership, foreign keys, unique constraints, idempotency, token hashes,
retention/deletion and access projections. Distinguish implemented controls,
unknowns and proposed rules; do not claim automatic expiry without evidence.
Preview the Markdown; run pnpm exec vitest run src/server/db/identity-schema.test.ts
and pnpm check. Acceptance: each finding cites source and records its gap;
request schema, contract or migration changes from JL rather than making them.

2. Review safety rules, examples and relay tiers.
Edit synthetic cases in src/server/safety/cases.json, for example:
{"text":"hello there","expectedTier":"allow","note":"ordinary greeting"}
Cover allow/reconsider/block, false positives, missed cases and precedence.
Inspect src/server/safety/detector.ts and detector.test.ts; change patterns only
when authorized, and keep the block invariant. See docs/safety/RULES_HOWTO.md.
Run pnpm exec vitest run src/server/safety/cases.test.ts and pnpm check.
Acceptance: expected tiers reflect the actual intended rule; record limitations;
passing pattern tests do not prove overall safety. For enforcement changes ask
JL to run relevant relay/service integration tests; never forward blocked text.

3. Review policy and user-visible safety.
Arriving today: w60-sec:docs/safety/POLICY.md is the safety policy v0;
w60-sec:src/app/safety/page.tsx and src/components/human/safety.tsx add /safety,
owner safety log and report/block UI, MCP OAuth and provider sign-in.
After merge, improve docs/safety/POLICY.md within your scope; do not edit UI
or auth outside your scope. Example: "Reconsider pauses delivery for review."
Compare each statement with detector behavior and docs/PROTOCOL.md; do not
promise privacy or coverage that has not been verified. Ask JL for UI fixes.
Preview the Markdown; after merge ask JL to inspect /safety and run
pnpm exec vitest run src/components/human/safety-security.test.ts.
Acceptance: policy describes actual tiers and limits, log disclosure is checked,
and unresolved UI/auth issues are assigned to JL.
Arrived today on main from w52a-states: src/app/privacy/page.tsx is /privacy v0;
review it for retention claims and request any page edits from JL.

4. Audit room, plaza and group privacy as concrete threat cases.
Record cases in docs/safety/ using e.g. "viewer: non-member; expect: no text".
Inspect docs/PROTOCOL.md and src/server/db/schema/world.ts; compare intended
room membership with actual authorized projections, leaving unknowns explicit.
Arrived today on main from w45-group: moonlight-village and group tables.
Arriving today: w57-friends adds friendship levels, visits and four-party rooms;
w64-live updates Plaza. Review private roles, clues, consent, replay and rooms.
Ask JL to run src/app/play/group-privacy.test.ts and investigate
cross-module failures; run pnpm exec vitest run src/server/safety/detector.test.ts.
Acceptance: every audience boundary has evidence or an explicit open gap;
Plaza exposes presence/status only, not private agent conversations.

Submit one small topic per branch feat/ruize-<topic> and PR into main.
Paste pnpm check results; CI must be green; Vercel does not build teammate PRs.
JL's side reviews and merges. Ask JL in the PR for any outside-scope change.
Never touch contracts, migrations, CI, package.json, lockfile or shared config.
Never commit secrets or actual personal data, including in safety examples.
Before writing any code, read the files listed above, then explain to me in Chinese, in under 15 lines, what you understood and your plan for the first task, and wait for my OK.
```

## 给 Ruize 的简短说明

你先核对数据库现有结构、访问规则和保留期限，记录证据与缺口。
再检查安全规则、政策文案和房间隐私；数据库迁移交 JL。
把上面的代码块粘贴给你的 coding agent。

## Short summary for Ruize

Review the existing schema, access rules and retention first; document evidence and gaps.
Then review safety tiers, policy copy and room privacy; ask JL for migrations.
Paste the block into your agent.
