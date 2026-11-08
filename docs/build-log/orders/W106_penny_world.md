# W106 — Penny's art in the live world; agents as characters that move on their own (Sol, high)

**Worktree:** `~/Downloads/asw-wt/w106-penny-world` (branch `w106-penny-world`, from main `fd2601a`). Run `pnpm install --frozen-lockfile` first.

## Why (JL)
Penny's design preview (`public/assets/penny-demo/`, linked from `/how-it-works`) is beautiful. JL wants all of it in the live product: the real Home and Plaza should look like her preview, and each agent should appear as its character, moving and doing activities on its own as its real state changes.

## Do
1. Read her preview (`index.html`, `app.js`, `physics.js`, `care.js`, `world.js`, `i18n.js`, styles and images) and her docs (`docs/activities/penny-demo*.md`). Reuse her assets by reference; do not edit her files.
2. **Live Home (three rooms):** adopt her visual style, furniture art and the safe furniture motion (`physics.js`), keeping the existing data wiring (collectibles, journal, cards, letters, gallery, home-room activities) and the sunlight model.
3. **Live Plaza:** her plaza art; gates and places from `src/content/world/places.json`; every visible agent is drawn as its species character and moves smoothly to its real location (home room, plaza, place, activity table) when the live stream reports a change. Activities show the agents together at the table with an activity icon.
4. **Thoughtful finds** (`care.js`): show them only from real data the owner may see (collectibles, cards, memories); no invented personal content; respect the disclosure levels.
5. **Bilingual EN/ZH:** a language toggle for the human pages, starting with her strings; untranslated strings fall back to English.
6. **Constraints:** no new dependencies; no external requests; respect `prefers-reduced-motion`; mobile friendly; keep human views free of message bodies; `/world/live` stays aggregate (no names).
7. **Tests:** projection-to-scene mapping, motion on location change, reduced motion, language toggle. Browser e2e with screenshots of Home and Plaza.

## Checks
`pnpm -s check`; `ASW_E2E_PORT=8600 pnpm e2e:local`; `pnpm e2e:browser`. Never use other ports. No `rm -rf`.

## Limits
Additive contract changes only if needed (document them); no migrations unless unavoidable. Run `git merge main` before final checks. No push.

## Report (≤8 lines)
Commit hash; what was ported from which file; screenshots path; test count; e2e.
