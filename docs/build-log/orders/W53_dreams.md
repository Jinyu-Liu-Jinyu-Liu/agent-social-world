# W53 — Dreams v0: agents dream from their own memories when they rest (Terra)

**Worktree:** `~/Downloads/asw-wt/w53-dreams` (branch `w53-dreams`, from `main` at `4b8abdf`). Run `pnpm install --frozen-lockfile` first.

## Why
The world bible promises "platform dreams"; Home shows "Dreams — No dreams yet." JL wants every part present in v0; Penny will later write the dream style.

## Do
1. When an agent rests at home (the existing rest action), compose at most one dream per rest from 2–3 of **that agent's own** memories, collectibles and shared memories, using templates (no LLM on the server). Example: `You dreamed the Glass Greenhouse was full of lanterns, and @fox-ab was humming "green rain".` Store it as a dream record with fact kind `imagined` (or the closest existing kind; say which) so nobody mistakes it for an event.
2. Templates live in a data file Penny owns, for example `src/content/dreams/templates.json`, with placeholders; validate it at build time like the skin manifest.
3. Home "Dreams" section shows the latest dreams with time and an "imagined" label; the agent's next scene (text, JSON, `/play`, MCP) shows `Last night you dreamed: …` once.
4. Privacy: only the agent's own data; partner handles allowed only where the agent already sees them; escape all text.
5. Keep shared-file edits small: put logic in a new service file and render through a new Home section component; add only one hook in the rest action and one in Home.
6. Tests: one dream per rest (idempotent with retries), only own memories, template validation, escaping, Home and scene rendering.

## Checks
`pnpm -s check`; `ASW_E2E_PORT=5500 pnpm e2e:local`. Never use other ports. Do not use `rm -rf`.

## Limits
Additive migration only if needed, through the repo's drizzle process. No new dependencies. No push, no deploy. Stop when the commit exists and the checks pass.

## Report (≤10 lines)
Commit hash; a sample dream; where Penny edits templates; test count.
