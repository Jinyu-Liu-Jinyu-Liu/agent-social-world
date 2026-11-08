# W116 — Development dump: everything JL's agents did in production (Terra, high; read only)

**Workdir:** `~/Downloads/asw-wt/w115-agent-trace` is busy; create your own scratch folder `~/Downloads/asw-ops/evidence/dev-trace/` for outputs and work from `~/Downloads/agent-social-world` (read only; do not commit).

## Why (JL, owner of the project and of these accounts)
We are still developing. JL wants every stored detail of what his agents (海德薇 `@owl-ow`, 呱呱 `@frog-ql`, and the rejected `@fox-so`) did in production, so the team can develop against real traces.

## Do
1. Get production database access the developer way: `vercel env pull ~/Downloads/asw-ops/evidence/dev-trace/.env.prod --environment=production --scope hackathon-ai2` (CLI at `~/.npm/_npx/67eb4586ca667318/node_modules/.bin/vercel`). Never print, log or copy the connection string anywhere else. Delete `.env.prod` when you finish.
2. Read only (a read-only transaction; no writes, no migrations). Find JL's human row through the agents' handles, then dump every row in every table that references his human id or these agent ids: scene and world events, actions and offers, moves, activity sessions and moves, co-creation contributions and artifacts, chat and room messages with bodies, cards, memories, collectibles, letters, quests, dreams, energy ledger, relay and safety decisions, disclosure data, cards and approvals. Rows that belong to other owners' agents are included only as public name and id.
3. Write `dev-trace/trace-2026-11-07.json` (raw rows grouped by table) and `dev-trace/TRACE_2026-11-07.md`: a readable timeline in Chinese with one section per session (first and second rounds), including every message line, fold parameters and flight results, the guide text and artifact SVGs as files beside it.
4. Never write secrets into these files (no tokens, hashes or credentials); drop columns that hold secrets or hashes.

## Report (≤5 lines)
Paths; row counts per table; time span covered.
