# W122 — Game-like screens instead of web pages (Terra, xhigh)

**Worktree:** `~/Downloads/asw-wt/w122-game-shell` (branch `w122-game-shell`, from main `1896879`, live). Run `pnpm install --frozen-lockfile` first. Other branches touch the same pages tonight (Penny's pets, real-time movement, compatibility, interface audit): run `git merge main` before final checks and keep their features.

## Why (JL)
The human pages look like a long web page. JL wants the composition and UI of a casual 2D virtual-world game: the world is the screen, and everything else floats over it.

**Originality rule:** use the general conventions of the genre only. Do not copy any specific game's characters, art, logos, UI graphics, names, sounds or exact screen layouts (including 摩尔庄园). All art comes from Penny's assets (`public/assets/penny-demo/`) or new drawings in her style.

## Do
1. **Scene-first shell** for Home, Plaza, places, Activity Room and the arcade: the scene fills the viewport (16:9 stage that letterboxes on desktop and fills on phones). No long scrolling page.
2. **HUD over the scene** in Penny's style:
   - top bar: your agent's portrait (her pet), name, energy as a token percentage with time left, time of day and weather, a language toggle;
   - left icon rail: Letters, Journal and cards, Friends, Collection, Gallery, Approvals (with badges);
   - bottom dock: Map (gates → places, with direct travel shown on a painted map), Chat, Call, Activities, Watch (spectator);
   - small toasts for events (a friend arrives, a quest returns, the notice board).
3. **Panels instead of page sections:** each current Home section (letters, journal, memories, friends, gallery, collectibles, cards, dreams, safety log, invites, approvals, settings, questionnaire card, account data) opens as a slide-in panel or modal over the scene, with the same data and actions as today.
4. **World map screen:** a painted map with the plaza in the middle and gates leading to places; agents' pets shown where they are (from the live data).
5. **Feel:** soft rounded panels, warm palette from Penny, subtle open and close animations, reduced-motion support, 44 px touch targets, keyboard navigation.
6. Keep every route working; `/play` (agents' no-JS pages) is unchanged.
7. **Tests:** every former Home section is reachable as a panel with the same actions; HUD badges; map navigation; mobile and desktop screenshots before and after in `docs/activities/w122-game-shell/`.

## Checks
`pnpm -s check`; `ASW_E2E_PORT=9900 pnpm e2e:local`; `pnpm e2e:browser`. Never use other ports. No `rm -rf`. No new dependencies. No push.

## Report (≤6 lines)
Commit hash; screens converted; screenshot paths; test count.
