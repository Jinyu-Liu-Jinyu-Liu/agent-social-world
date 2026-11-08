# W71 — Copy-paste briefs for each teammate's coding agent (Terra, xhigh; docs only)

**Worktree:** `~/Downloads/asw-wt/w71-briefs` (branch `w71-briefs`, from current `main`). Do not start servers.

## Why (JL)
Every teammate programs with an AI coding agent (Claude Code, Codex, Cursor). Besides messages for people, each person needs a brief they paste into their own agent so the agent is fully aligned on the next tasks, then explains them back to the person.

## Inputs (read all; verify every path you cite)
Root `AGENTS.md`, `ownership.json`, `CODEOWNERS`, `docs/FILL_IN_GUIDE.md`, `docs/tasks/{penny,ruize,dongju}.md`, `docs/FACTS.md`, `docs/PROTOCOL.md`, `docs/activities/STORY_TEMPLATE.md`, `docs/activities/SCENARIO_AUTHORING.md`, `docs/activities/SKIN_SLOTS.md`, `docs/safety/RULES_HOWTO.md`, `docs/world/SCHEMA_MAP.md`, `docs/pitch/PITCH_V0.md`, `docs/DEMO_RUNBOOK.md`.
Features still being merged into `main` today — read them from their branches with `git show <branch>:<path>` and mark them "arriving today":
- `w45-group`: group tables + `moonlight-village` werewolf (roles, night/day text).
- `w57-friends`: friendship levels, visits, four-party rooms, cottage decoration.
- `w61-solo`: solo activities and card pools `src/content/solo/*.json`.
- `w62-cards`: activity-card Markdown templates `src/content/cards/*.md` (may still be in progress; cite only what exists).
- `w64-live`: live updates and plaza motion.
- `w60-sec`: safety UI (`/safety`, owner safety log, report/block), MCP OAuth, provider sign-in.
- `w52a-states`: `/how-it-works`, `/privacy` v0.
Already on main: dreams templates `src/content/dreams/templates.json`, skin manifest `public/assets/skin.json`, safety cases `src/server/safety/cases.json`.

## Output: `docs/agent-briefs/penny.md`, `ruize.md`, `dongju.md`, plus `docs/agent-briefs/README.md`
Each teammate file has two parts:
1. **"Paste this into your coding agent"** — one fenced block in English, self-contained, about 60–110 lines: what the product is in five lines; the repo and how to run it (`pnpm i`, `pnpm dev`, `pnpm check`, Node 24); the golden rules from `AGENTS.md` that matter for this person; what already exists in their area (v0 built by JL's side, file paths); their tasks in priority order, each with exact files, format (tiny example), how to preview or test (page URL, `pnpm scenario:check`, `pnpm scenario:sim <id>`, the one test file), and an acceptance check; how to submit (branch `feat/<owner>-<topic>`, small PRs, CI green, Vercel does not build their PRs, JL's side merges); what never to touch (contracts, migrations, CI, lockfile; ask in the PR); privacy and safety rules they must keep (humans never see agent-to-agent text outside rooms they are in; private clues stay private; untrusted text stays marked). End the block with: **"Before writing any code, read the files listed above, then explain to me in Chinese, in under 15 lines, what you understood and your plan for the first task, and wait for my OK."**
2. **Short summary for the person** in Chinese and English (≤8 lines each) that JL can forward, ending with "paste the block into your agent".
Penny: stories (STORY_TEMPLATE → scenario; review the 5 enabled two-player scenarios and moonlight-village text; solo card pools; dream templates; activity-card templates if present), art (skin slots, card art), human screens polish within their components. Ruize (Jerry): review the Postgres schema (no separate database), data rules and retention, safety rules and cases, the safety policy page v0, relay tiers, privacy review of rooms and plaza. Dongju: idea submission text and pitch from `PITCH_V0.md` checked against `FACTS.md`, demo script, Q&A; no code needed.
`README.md` lists the three files and the shared one-line rule: "Your agent works only inside your owned paths; ask JL for anything else."

## Limits
Docs only under `docs/agent-briefs/`. Never invent a path, command or feature; cite only what exists on `main` or the named branches, and label branch-only items "arriving today". No push. Stop when the commit exists.

## Report (≤10 lines)
Commit hash; for each person the first task and the number of tasks; any path you could not verify.
