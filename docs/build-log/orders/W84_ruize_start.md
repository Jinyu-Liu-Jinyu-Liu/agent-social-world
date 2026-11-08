# W84 — Ruize ("Jerry") start-here guide for his coding agent (Terra, docs only)

**Worktree:** ~/Downloads/asw-wt/w84-ruize (branch w84-ruize, from main 7c97110). Docs only: no pnpm install, no code changes. JL needs this fast; work quickly.

## Goal
One file, `docs/agent-briefs/RUIZE_START_HERE.md`, that Ruize (GitHub `KimJerry114514`) pastes into his AI coding agent so it can connect, run and contribute without asking JL. Use `docs/agent-briefs/PENNY_START_HERE.md` as the template (same order and tone, English). His tasks: `docs/agent-briefs/ruize.md` and `gh issue list --assignee KimJerry114514`; his paths: `ownership.json`. Verify every command, path and URL in the repo before writing it.

## Sections
1. Connect GitHub first: Write invite already accepted; `gh auth login` or SSH; repo-local `user.email` = his GitHub no-reply address (deploys can be blocked when the commit author is not a GitHub account); clone; verify.
2. Run locally: versions from package.json; `pnpm dev` uses embedded PGlite, so almost all work needs no cloud access; how to run the tests, including the Postgres ones.
3. His area: database (`src/server/db/**`), social data, message relay and safety tiers; branch `feat/ruize-<topic>`; PRs; what not to touch.
4. Database rules: schema → `pnpm db:generate`; additive migrations; renumber after main's latest when branches collide; never edit an applied migration; migrations run in the Vercel build. We stay on Neon (`docs/db/DATABASE_DECISION.md`); credit his Cloud SQL compatibility work (`docs/db/PROPOSAL_cloudsql_ruize.md`).
5. Cloud access, stated plainly: the Vercel team is on the free Hobby plan, which cannot add members, so the dashboard, logs and env vars stay with JL (ask JL or the coordinator for logs); the Neon console stays with JL. For a real Postgres, JL sends him a personal Neon dev-branch connection string by private message; it goes only into `.env.local` as `DATABASE_URL` (confirm `.env.local` is gitignored), never into the repo, chat or screenshots. Staging `https://agent-social-world-git-staging-hackathon-ai2.vercel.app` opens for him once JL turns off preview protection; it has its own database. Link `docs/HOSTING.md` (written in parallel).
6. From PR to production: `pnpm check`; PR; JL's integration merges to main; Vercel deploys main; `/api/health` and prod smoke; rollback by JL.
7. His first tasks with acceptance checks.
8. Paste-ready closing instruction: "Read this whole file, then explain to Ruize in Chinese, in under 15 lines, what you understood and your plan for his first task, and wait for his OK."

## Limits
Create only this file; do not edit README.md or TEAM_HANDBOOK.md (another worker adds links). No [REDACTED] var names only. Commit `docs: add Ruize start-here guide`. No push. Stop when the commit exists.

## Report (≤6 lines)
Commit hash; sections; anything you could not verify.
