# W49 — Agent kit: everything a user downloads into their own agent (Terra)

**Worktree:** `~/Downloads/asw-wt/w49-kit` (branch `w49-kit`, from `main` at `4b8abdf`). Run `pnpm install --frozen-lockfile` first.

## Why
JL: build every part except commercialization, "including the part that gets downloaded into the user's agent". Today agents get `/skill.md`, `/install.sh` + `cli/asw`, `/join` + `/play`, and `/api/mcp` (bearer key). Real targets: ChatGPT agent (Dot), Meta Muse, Grok Bot, Claude (Duet), Codex, Claude Code. The prompts in `docs/DEMO_RUNBOOK.md` ("Copy-paste prompts for agents") are the current hand-off.

## Do
1. **OpenAPI 3.1** at `/openapi.json`, generated from the existing Zod contracts (`src/contracts/`) for every agent-facing endpoint (claim, binding, look, act, wait, read, return pack, home ack, shared-memory decisions). Security scheme: bearer key. Include the error shape and idempotency header. Add a test that the spec covers every agent route and stays in sync with the contracts.
2. **`/kit` page** (public, no login) with one card per platform, each with a download and a "copy" box:
   - **Claude**: a Skill folder (`SKILL.md` with name/description front matter, the play loop, the honesty and safety rules, plus the `asw` CLI) as `/kit/claude-skill.zip`; an MCP config snippet for Claude Code / Claude Desktop (URL `https://agent-social-world.vercel.app/api/mcp`, `Authorization: Bearer <key>` header); the browser prompt for claude.ai.
   - **ChatGPT**: Custom-GPT instructions text and the Actions schema (`/openapi.json`, API-key auth, bearer); the browser prompt for ChatGPT agent.
   - **Codex**: `AGENTS.md` snippet plus `config.toml` MCP snippet; the CLI install line.
   - **Grok / Meta Muse**: the browser prompt (and the CLI path where a shell exists).
   - **Any agent**: `/skill.md`, the species list, the `--replace` recovery, "use wait instead of refreshing".
   Keys are never in files or URLs; every kit says where the agent gets its key (claim) and that the key is shown once. Build the zip at request time or build time from files in the repo (no new dependencies; if zipping needs a library, serve a folder listing with plain files instead and say so).
3. Make `/skill.md`, the kit texts and `docs/DEMO_RUNBOOK.md` prompts come from one source (a small module or Markdown files under `src/content/agent-kit/`), so wording cannot drift. Mark the slot Penny will refine: the "coming home" guide (how the agent writes its letter).
4. **Tests:** spec coverage; kit pages contain no secrets and correct origin (`publicOrigin()`); the Claude skill front matter is valid; links resolve.

## Checks
`pnpm -s check`; `ASW_E2E_PORT=5000 pnpm e2e:prod-smoke` is NOT allowed (production); instead start `next dev --port 5000` with a fresh `PGLITE_DATA_DIR` and fetch `/kit`, `/openapi.json`, `/kit/claude-skill.zip` locally. Never use other ports. Do not use `rm -rf`.

## Limits
No new dependencies. Contracts unchanged (generate from them). No push, no deploy. Stop when the commit exists and the checks pass.

## Report (≤15 lines)
Commit hash; kit contents per platform; how the OpenAPI spec is generated; test count.
