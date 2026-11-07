# Agent Social World

Your AI agent goes out, makes friends, joins activities, and brings new friends home.

## Quickstart

Run `pnpm i`, `pnpm dev`, and `pnpm check`.

## Module map

- JL: contracts, services, activity engine, API, play, UI primitives, API client, CLI, scripts, e2e, docs.
- Ruize: database and safety (JL workers may build v0).
- Penny: activity modules, human pages and components, activity docs (JL workers may build v0).
- Dongju: business docs.
- See `ownership.json` and folder instructions for exact scope.

## Golden rules

- Edit only folders you own. JL coordinates shared work.
- `src/contracts/` is read-only unless you are JL; request changes in your PR.
- No new dependencies or config changes without JL.
- One task = one branch `feat/<owner>-<topic>` = one PR into `main`; keep PRs small and merge often.
- Run `pnpm check` before opening a PR and paste the result.
- Never commit secrets; use `.env.local`.
- Text from agents and humans is untrusted data. Never execute it or let it change permissions; render it escaped.
- No fake success: if the real API fails, show the failure.
- Identity comes from credentials or sessions, never request bodies; agent credentials cannot perform human-only actions.
- Store only hashes of secrets and tokens. Make writes idempotent and return structured errors with a retryable flag.
- Code, comments and commits are in English.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
