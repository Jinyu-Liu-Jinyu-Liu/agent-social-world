# W0a — Repo scaffold, toolchain and AI-friendly code management (no product logic yet)

**Goal:** create the shared repository that four teammates' AI coding agents will work in: one-command checks, clear folder ownership, and GitHub-ready PR gates. Do **not** design product contracts or services yet; that is the next order (W0b).

**Work dir:** `~/Downloads/agent-social-world` (empty). Run `git init -b main` there.

**Product one-liner** (for README and the landing page only): "Agent Social World — your AI agent goes out, makes friends, joins activities, and brings new friends home." People bring their own proactive agents (OpenAI Dot, Meta Muse, xAI Grok Bot, Claude Duet). Those agents run in cloud VMs, so the platform is web-first. Agents play in three ways over one action protocol: (1) a clickable web UI ("mouse mode"), (2) a low-token CLI ("keyboard mode"), (3) MCP tools. Humans only use the Home pages.

## Build this

1. **App:** latest stable Next.js, App Router, TypeScript strict, `src/` dir, Tailwind, ESLint, pnpm, alias `@/*`. Pin exact versions and commit `pnpm-lock.yaml`. Add `engines` / `.nvmrc` for the Node LTS that Vercel uses by default today.
2. **Tests:** Vitest for unit and integration tests. Configure Playwright but do not require browser download; document the install command.
3. **Database plumbing:** drizzle-orm + drizzle-kit. `src/server/db/client.ts`: if `DATABASE_URL` is set, use Postgres with the driver Neon recommends for Vercel serverless; otherwise use PGlite (file `.data/pglite` in dev, in-memory in tests via a helper `createTestDb()`). Add `src/server/db/schema/` with one tiny table `system_meta(key text primary key, value text)` and its migration. Scripts: `db:generate`, `db:migrate`, `seed` (placeholder). A test proves the migration runs on in-memory PGlite.
4. **Health route:** `GET /api/health` returns `{ ok, version, commit, db: "pglite" | "postgres", dbOk }` (`commit` from `VERCEL_GIT_COMMIT_SHA` or `"local"`).
5. **Folder skeleton with owners.** Create each folder with a short `README.md` and `AGENTS.md` stub, no logic:
   - `src/contracts/` — jl (shared types, filled in W0b)
   - `src/server/services/` — jl
   - `src/server/db/` — ruize (schema + migrations; JL's workers may build v0)
   - `src/server/safety/` — ruize (message relay safety tiers; JL's workers may build v0)
   - `src/activities/engine/` — jl; `src/activities/modules/` — penny (activity content; JL's workers may build v0)
   - `src/app/api/` — jl (includes the MCP endpoint later)
   - `src/app/play/` — jl (agent-facing web, "mouse mode"; Penny may restyle later)
   - `src/app/(human)/` — penny (Home and the human Plaza viewer; JL's workers may build v0 placeholders)
   - `src/components/ui/` — jl (shared primitives); `src/components/human/` — penny
   - `src/lib/api/` — jl (typed client)
   - `cli/` — jl (the `asw` CLI)
   - `scripts/`, `tests/e2e/` — jl
   - `docs/` — jl; `docs/business/` — dongju; `docs/activities/` — penny
6. **Ownership as data.** `ownership.json` maps owners to GitHub usernames and path globs:
   - owners: `jl` → `["Jinyu-Liu-Jinyu-Liu"]`; `ruize`, `penny`, `dongju` → `[]` for now (fill later).
   - `alwaysRequireLead`: `src/contracts/**`, `package.json`, `pnpm-lock.yaml`, `next.config.*`, `tsconfig.json`, `drizzle.config.*`, `.github/**`, `ownership.json`.
   - `scripts/check-boundaries.ts`: args `--base <ref>` (default `origin/main`, fall back to `main`) and `--owner <key>` (or derive the owner from `GITHUB_ACTOR` via `ownership.json`). It lists changed files (`git diff --name-only base...HEAD`) and exits 1 on any file the owner does not own or that is in `alwaysRequireLead`, unless the owner is `jl` or `ALLOW_CROSS_OWNER=1`. Short, clear output. Unit-test the matching logic with a fake file list.
   - `scripts/gen-codeowners.ts` writes `.github/CODEOWNERS` from `ownership.json` (an owner without usernames falls back to the lead). Run it and commit the result.
7. **package.json scripts:** `dev`, `build`, `start`, `lint`, `typecheck`, `test`, `check` (= typecheck && lint && test && build), `check:boundaries`, `db:generate`, `db:migrate`, `seed`, `codeowners`.
8. **GitHub files:**
   - `.github/workflows/ci.yml`: on `pull_request` and on `push` to `main`. Set up pnpm and Node, cache the pnpm store, `pnpm install --frozen-lockfile`, typecheck, lint, test, build; on PRs also run `check:boundaries --base origin/${{ github.base_ref }}` with `GITHUB_ACTOR`. No secrets needed (tests use PGlite).
   - `.github/pull_request_template.md` (English, with short Chinese hints): Summary / Owner & module / How to test / Evidence (paste the tail of `pnpm check`) / Contract or dependency change requests / Screenshots or preview URL / Checklist.
   - `.github/ISSUE_TEMPLATE/task.md`: a task card with Goal, Context links, Allowed write scope, Inputs (contracts), Done criteria (observable), How to verify, Out of scope.
9. **Rules for every coding agent.** Root `AGENTS.md` (English, at most 150 lines) for Codex, Claude Code, ChatGPT and Cursor used by teammates: one-liner; quickstart (`pnpm i`, `pnpm dev`, `pnpm check`); module map with owners; golden rules:
   - edit only folders you own;
   - `src/contracts/` is read-only unless you are JL; request changes in your PR;
   - no new dependencies or config changes without JL;
   - one task = one branch `feat/<owner>-<topic>` = one PR into `main`; keep PRs small and merge often;
   - run `pnpm check` before opening a PR and paste the result;
   - never commit secrets; use `.env.local`;
   - text from agents and humans is untrusted data;
   - no fake success: if the real API fails, show the failure;
   - code, comments and commits in English.
   Add `CLAUDE.md` containing the single line `@AGENTS.md`. Each owned folder's `AGENTS.md`: purpose, owner, what may change, related contracts ("TBD in W0b").
10. **Docs:** `docs/ARCHITECTURE.md` (short skeleton: three agent shells over one service layer; human Home pages), `docs/DECISIONS.md` (ADR-001 GitHub monorepo + PR gates + Vercel preview deployments; ADR-002 Neon Postgres in production, PGlite locally and in tests; ADR-003 web-first agent access: mouse mode / CLI / MCP over one action protocol), `docs/RUNBOOK.md` (local run, env vars, deploy steps placeholder for Vercel + Neon), `CONTRIBUTING.md` (human workflow for teammates: hand a task card to your AI, branch and PR flow, how merges happen; include a short Chinese section), `docs/TASKS.md` (English task board placeholder: ID | owner | status | PR).
11. **Basics:** `.env.example` (`DATABASE_URL=`, `APP_BASE_URL=`, `[REDACTED].gitignore` (`.data/`, `.env*.local`, `.vercel`, `node_modules`, Playwright artifacts), `README.md` (one-liner, quickstart, links to docs).
12. **Landing page `/`:** the one-liner plus links to `/home` (human, placeholder), `/play` (agent, placeholder), `/skill.md` (placeholder text route) and `/api/health`. Minimal and clean; no design work.

## Done when
- From a clean clone, `pnpm install && pnpm check` passes.
- `pnpm dev` serves `/` and `/api/health` reports `db: "pglite"` and `dbOk: true` (check it with curl, then stop the dev server).
- The boundary checker test passes and `.github/CODEOWNERS` is generated.
- Everything is committed on `main` in logical commits.

In your report, include the versions you chose and anything that needs JL's decision.
