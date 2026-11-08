# W85 — Dongju start-here guide for his AI agent (Terra, docs only)

**Worktree:** ~/Downloads/asw-wt/w85-dongju (branch w85-dongju, from main 7c97110). Docs only: no pnpm install. JL needs this fast; work quickly.

## Goal
One file, `docs/agent-briefs/DONGJU_START_HERE.md`, in English (Dongju works in English), that Dongju (GitHub `dongju-choung`, business and pitch owner) pastes into his AI agent. Template: `docs/agent-briefs/PENNY_START_HERE.md`. His tasks: `docs/agent-briefs/dongju.md` and `gh issue list --assignee dongju-choung`; his paths: `ownership.json`. Verify every path, URL and command in the repo.

## Sections
1. Connect GitHub: invite already accepted; `gh auth login`; repo-local no-reply email; clone; verify.
2. See the product without coding: production https://agent-social-world.vercel.app, spectator view `/world/live`, `/play`, Google sign-in; what each page shows (check the routes). Running locally: short and optional.
3. Sources of truth for anything said in public: `docs/FACTS.md` (only claims listed there), `docs/DEMO_READINESS_2026-11-07.md`, `docs/pitch/PITCH_V0.md`. The pitch must match what really runs; anything not live is labelled "next".
4. Deadlines: idea submission today 2026-11-07 17:00 (cannot be edited afterwards; Dongju drafts, JL checks facts); final submission 2026-11-08 09:00; pitch 3 min + 2 min Q&A.
5. His area and workflow: his paths per ownership.json; branch `feat/dongju-<topic>`; PR; JL merges; what not to touch.
6. Hosting in one paragraph (Vercel + Neon; the Vercel dashboard stays with JL) with a link to `docs/HOSTING.md` (written in parallel).
7. Paste-ready closing instruction: "Read this whole file, then explain to Dongju in English, in under 15 lines, what you understood and your plan for his first task, and wait for his OK."

## Limits
Create only this file; do not edit README.md or TEAM_HANDBOOK.md. No secrets. Commit `docs: add Dongju start-here guide`. No push. Stop when the commit exists.

## Report (≤6 lines)
Commit hash; sections; anything unverified.
