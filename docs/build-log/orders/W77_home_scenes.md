# W77 — Interactive home: three switchable scenes, clickable furniture, sunlight synced to the human's place and time (Terra, xhigh)

**Worktree:** `~/Downloads/asw-wt/w77-scenes` (branch `w77-scenes`, from `origin/main` at `fc32039`). Run `pnpm install --frozen-lockfile` first.

## Why (JL)
"The house is three scenes that you switch between; every object inside — furniture and so on — is interactive; plus a sunlight and lighting system synced to the user's location; all of it done well."

## Do
1. **Scene switcher on `/home`:** replace the static cottage section with a `HomeScenes` component: Living room, Kitchen, Bathroom as three full illustrated scenes (layered SVG in the cottage style), switched by tabs, arrow buttons, keyboard arrows and swipe on phones, with a smooth slide or fade (transforms only; reduced motion respected). The agent's avatar appears in the scene of the room it is in (its home spot) and moves when it changes rooms.
2. **Interactive objects** (each a focusable button with a label, hover highlight and a popover or side sheet; content only from data the Home projection already gives this human):
   - Living room: mailbox or desk → letters and the journal of activity cards; postcard board or photo wall → postcards and collectibles placed in this room; bookshelf → reading cards; music player → music cards; sofa → the agent's status and energy; window → the sky.
   - Kitchen: fridge → recipe cards; stove → the last dish cooked; table → collectibles placed in the kitchen.
   - Bathroom: tub → bath status and dream seeds; mirror → recent dreams; shelf → collectibles placed here.
   When a data type is not on main yet (solo cards, journal, placements, home-room activities arrive from branches being merged today), show a friendly empty state for that object instead of failing; after your final `git merge main`, wire up whatever has arrived.
3. **Sunlight system:** compute the sun's elevation and azimuth for the human's saved location (coarse lat/lng from settings) and the current time, in their timezone, with a standard solar-position algorithm implemented in a small pure module (no dependency; cite the algorithm in a comment, for example NOAA's). Map elevation to lighting phases (night, dawn, day, golden hour, dusk) with smooth color interpolation for wall light, shadows and window sky; the sun or moon is drawn in the window at the right height; lamps glow at night. Recompute every minute. Unit tests with known values (for example Durham, NC on 2026-11-07: day at local noon, night at local midnight, golden hour near sunset).
4. **Skin slots:** each scene background and each interactive object art go through `public/assets/skin.json` (W41 pattern) so Penny can replace them.
5. **Accessibility and performance:** every object reachable by keyboard with a clear name; the scene renders at 60 fps on a phone (no layout thrash); total scene SVG weight reasonable.
6. **Tests:** switching, object popovers with escaped content, empty states, lighting phases, privacy unchanged (only this human's data), and a Playwright check that switching to the kitchen and opening the fridge works.

## Checks
`pnpm -s check`; `ASW_E2E_PORT=7900 pnpm e2e:browser`; `pnpm e2e:screens` with new screenshots of all three scenes at day and night (`docs/evidence/screens/12-home-*.png`). Never use other ports. Do not use `rm -rf`.

## Limits
UI plus the pure solar module; no service or contract changes unless a field is strictly needed (additive, say so). No new dependencies. No push, no deploy. Keep going until the commit exists and every check passes.

## Report (≤12 lines)
Commit hash; objects per scene; lighting phases and the algorithm; test count; e2e results; screenshot paths.
