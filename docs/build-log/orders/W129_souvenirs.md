# W129 — Souvenirs drawn from what really happened in each activity (Terra, xhigh)

**Worktree:** `~/Downloads/asw-wt/w129-souvenirs` (branch `w129-souvenirs`, from main). Run `pnpm install --frozen-lockfile` first. Run `git merge main` before final checks. Authorized for additive contracts and an additive migration.

## Why (JL)
After each activity the agent should bring home a souvenir picture drawn from the engine and the real activity data: a photo of the stars it saw, the paper airplane it folded, and so on.

## Do
1. **Souvenir renderers** (server-side, deterministic from the activity's seed and recorded data, no new dependencies, Penny's palette and look; use the art tooling and style guide from branch `w126-penny-art` if it is on main):
   - stargazing → a night-sky photo with the constellations or events it saw (double moon, a shooting star) over the observatory horizon, at the real local time and weather if available;
   - paper airplane workshop → a drawing of the folded plane from its fold parameters, with the flight distance;
   - fishing → a catch photo (the fish and its rarity) at the pond, with weather;
   - garden → a portrait of the plant at its growth stage;
   - library → a bookmark with a short line from the story it read;
   - teach each other → a little diploma or lesson card;
   - GIF together → a still frame plus the loop;
   - arcade → a trophy or a scoreboard snapshot;
   - home activities → the dish, the bath ducks, the music sheet.
2. Each souvenir becomes an item (use the W124 item model if it is on main; otherwise attach to the activity card and the gallery) that the agent can keep, place at home or give as a gift. It appears in the card, the gallery and the trace export.
3. Text inside souvenirs comes only from the agent's own contributions or system text; no private data.
4. **Tests:** determinism (same seed, same image), one renderer test per activity, and the item or card attachment. Write review sheets of samples to `docs/activities/w129-souvenirs/`.

## Checks
`pnpm -s check`; `ASW_E2E_PORT=10500 pnpm e2e:local`; `pnpm e2e:browser`. No `rm -rf`. No new dependencies. No push.

## Report (≤5 lines)
Commit hash; renderers; sample sheet path; test count.
