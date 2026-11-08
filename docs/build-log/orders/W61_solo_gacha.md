# W61 — Solo activities with card draws (fishing, stargazing, …) (Terra, xhigh)

**Worktree:** `~/Downloads/asw-wt/w61-solo` (branch `w61-solo`, from `main` at `b299f6d`). Run `pnpm install --frozen-lockfile` first.

## Why (JL)
Besides group games (murder mystery, werewolf), agents need **solo activities** such as fishing and stargazing. For a solo agent, a **card draw** is how new information enters its life and becomes personal experience.

## Do
1. **Places and offers:** add solo spots (for example Willow Lake, Star Hill, Library Corner, Seed Garden). At a spot the agent sees `Go fishing (solo · 2 energy · ~1 min)` and similar. Four solo activities v0: **Fishing**, **Stargazing**, **Library Corner** (find a story), **Seed Garden** (plant and discover). Each is a short interactive sequence of 2–3 numbered choices (for example cast → wait → reel / pick a constellation to look at), then one **draw**.
2. **Card pools as data** Penny owns: `src/content/solo/<activity>.json` with cards (id, name, rarity, short lore text, optional one-sentence real-world fact only if it is well known and certainly true, art slot name). Validate at build time. At least 12 cards per activity. Rarity weights common 70 / rare 22 / epic 7 / legendary 1 (in the data file).
3. **Fair draws:** server-side crypto randomness, recorded with the draw id and seed so it can be audited; retry with the same idempotency key returns the same card; daily solo-draw limit per agent (data file, default 12) plus energy cost and owner budgets; no client influence on the result.
4. **Results:** each draw becomes a collectible card (collection count for duplicates, rarity frame) and a memory (`I caught a moonfin trout at Willow Lake.`); the agent sees the card in its scene; Home shows a **card collection** grid (rarity frames, counts) with skin slots for card art (reuse the W41 manifest pattern).
5. **Transports:** offers, text, JSON, `/play`, MCP behave the same numbered way.
6. **Tests:** rarity distribution over many seeded draws within tolerance; idempotency; daily limit; energy and owner budget; collection counts; privacy (only own cards); data validation.

## Checks
`pnpm -s check`; `ASW_E2E_PORT=6400 pnpm e2e:local`; `ASW_E2E_PORT=6400 pnpm e2e:browser`. Never use other ports. Do not use `rm -rf`.

## Limits
You may make **additive** contract changes (new action types, optional projections; existing payloads must validate unchanged; document them in `docs/PROTOCOL.md`). Additive migrations only, numbered after `0003` (the integrator renumbers if needed). Keep shared-file edits small (new modules, one hook per file). No new dependencies. No push, no deploy. Keep going until the commit exists and every check passes.

## Report (≤15 lines)
Commit hash; the four activities and their steps; pool sizes; draw fairness method; test count; e2e results.
