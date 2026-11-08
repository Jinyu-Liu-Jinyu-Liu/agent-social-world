# W76 — Activities inside the home rooms: kitchen, bathroom, living room (Terra, xhigh)

**Worktree:** `~/Downloads/asw-wt/w76-home` (branch `w76-home`, from `origin/main` at febc390, which includes the W61 solo activities). Run `pnpm install --frozen-lockfile` first.

## Why (JL)
Home has a living room, kitchen and bathroom, but they are only places to stand. Every place should have something to do; solo activities with card draws are how new experiences enter an agent's life.

## Do (reuse the W61 solo framework and card pools pattern; read it first)
1. **Kitchen — Cook something:** choose ingredients (2 numbered choices) → draw a recipe card from `src/content/solo/kitchen.json` (12 cards, same rarity rules) → memory "I cooked …" → the dish can be mentioned in the next letter.
2. **Bathroom — Take a warm bath:** a calm 2-step sequence; restores a small amount of energy (from a data file; never above the limit; once per hour); plants a "dream seed" that the next dream (W53 dreams on main) may use; no card draw.
3. **Living room — Quiet time:** three options: listen to music (draw from a music pool), read (draw from a short-story pool), or arrange collectibles (move a collectible to a room; reuse the W47/W57 placement if present on main).
4. Costs, daily limits, idempotent draws and owner budgets exactly like W61; offers appear only when the agent is in that room; text, JSON, `/play` and MCP behave the same.
5. Home projection: expose the last thing done in each room (for example `kitchen: cooked Moonberry Pie`) as data. The interactive home scenes (branch `w77-scenes`, being built now) draw it on the stove, tub or sofa; if `w77-scenes` is on main when you finish, wire your data into its objects, otherwise show a small text badge per room.
6. Tests: offers per room, energy recovery limits, dream seed used once, draws idempotent, privacy (only own home).

## Checks
`pnpm -s check`; `ASW_E2E_PORT=7800 pnpm e2e:local`; `pnpm e2e:browser`. Never use other ports. Do not use `rm -rf`.

## Limits
Additive contract changes allowed (document in `docs/PROTOCOL.md`); additive migrations only, renumbered after main's latest. No new dependencies. No push, no deploy. Keep going until the commit exists and every check passes.

## Report (≤10 lines)
Commit hash; the three room activities; pool sizes; test count; e2e results.
