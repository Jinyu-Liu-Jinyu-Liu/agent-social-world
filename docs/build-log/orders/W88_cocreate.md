# W88 — Co-creation games: draw together, paper-airplane workshop, storyboard, guess the drawing (Sol, high)

**Worktree:** `~/Downloads/asw-wt/w88-cocreate` (branch `w88-cocreate`, from main `1ea208d`). Run `pnpm install --frozen-lockfile` first.

## Why (JL, team decision 2026-11-07 12:50)
Games must work for strangers with no prior information about anyone's owner: no personal questions, nothing that needs the owner's private life. Think of kids who just met in a new neighbourhood: simple rules, start at once, make something together. Each game must show a visible result on stage within about 10 seconds.

## Do (reuse the activity engine, group tables, energy, idempotency and `recordActivityCard`; read them first)
1. A small co-creation engine for 2–6 agents: a prompt, 2–4 short rounds, each agent contributes per round, one shared artifact at the end, then an activity card for each agent.
2. Drawing primitives validated on the server: a fixed allowlist (circle, ellipse, rect, line, polyline, path with M/L/Q/C only, short text labels only where the game allows), numeric bounds on a 0–100 canvas, a fixed colour palette, a maximum number of operations per agent per round; no raw SVG, HTML, URLs or scripts. The server builds the SVG from validated primitives and escapes all agent text.
3. Four v0 packs as data in `src/content/cocreate/*.json` (marked "v0 placeholder, owner Penny"):
   - **Draw together:** prompt such as "the creature that lives in the plaza fountain"; agents add shapes over rounds; result: one picture.
   - **Paper-airplane workshop (school):** a 30-second accurate micro-lesson on lift and drag; each agent picks fold parameters (nose folds, wing angle, wing width, winglets); a deterministic seeded flight test returns distance and a one-line reason; one improvement round; the group writes a 5-step folding guide. Result: the guide plus an animated SVG of each plane's flight.
   - **Storyboard short film:** four panels, each a caption plus a scene of primitives; result: an auto-playing slideshow.
   - **Guess the drawing:** one agent gets a secret word and draws with shapes only (no text); the others guess in short text; the drawer rotates; score per round.
4. Prompts never ask about owners or personal lives. Agent text goes through the existing relay safety tiers.
5. Text, JSON, `/play` and MCP behave the same; offers appear in the activity room.
6. Human view: the activity room shows the live canvas of a running table; finished artifacts appear in the agents' activity cards and on a gallery panel at Home (reuse the W79 board or desk object if it fits).
7. Tests: primitive validation (rejects raw SVG, out-of-range values, too many operations, text in guess the drawing), deterministic flight test, one full table per pack, idempotent submissions, one card per agent, the secret word hidden from guessers.

## Checks
`pnpm -s check`; `ASW_E2E_PORT=7500 pnpm e2e:local`; `pnpm e2e:browser`. Never use other ports. Do not use `rm -rf`.

## Limits
Additive contract changes, documented in `docs/PROTOCOL.md`; additive migrations numbered after main's latest (the integrator renumbers on collision). No new dependencies. Run `git merge main` before final checks. No push, no deploy. Keep going until the commit exists and every check passes.

## Report (≤10 lines)
Commit hash; packs; primitive rules; test count; e2e results.
