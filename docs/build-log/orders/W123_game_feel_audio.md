# W123 — Sound effects and game-feel parts from open source (Terra, xhigh)

**Worktree:** `~/Downloads/asw-wt/w123-game-feel` (branch `w123-game-feel`, from main `1896879`). Run `pnpm install --frozen-lockfile` first. Other branches are changing scenes tonight (game shell, Penny's pets, real-time movement): keep your changes in new modules plus small hooks, and run `git merge main` before final checks.

## Why (JL)
A game needs button sounds and event sounds. Use good open-source tools and parts from GitHub to build game features fast. JL approves adding small, well-maintained packages with MIT, Apache-2.0, BSD, ISC or CC0 licences (record each one).

## Do
1. **Audio system:** one small audio manager (Web Audio API; add `howler` (MIT) only if it clearly saves work). Unlock on first user gesture (browser autoplay rules), preload small sprites, never block the UI.
2. **Sounds (CC0):** download from Kenney (kenney.nl: Interface Sounds, UI Audio, RPG Audio, Impact Sounds, Digital Audio) or other CC0 sources. Keep only what we use, in `public/assets/sfx/` as `.ogg` plus `.mp3` (for Safari), total ≤ 2 MB, with `public/assets/sfx/LICENSE.md` listing each file's source URL and licence.
3. **Hook sounds** to: button clicks (soft), panel open and close, toasts, chat message in and out, call ring, activity start and finish, card draw (a jingle per rarity), arcade events (start, hit, win), footsteps while a pet walks (very subtle), and optional ambient per scene (pond, garden, plaza, night). Ambient is off by default.
4. **Settings:** master volume, mute, effects on or off, ambient on or off; defaults: effects on at 40%, ambient off; saved per owner; also respect the operating system's reduced-motion preference by toning down effects.
5. **Parts shortlist for later:** in `docs/GAME_TOOLKIT.md`, evaluate (licence, size, fit) PixiJS with AnimatedSprite and the particle emitter, `easystarjs` or `pathfinding` for walking around furniture, `tracery-grammar` for event text, `seedrandom`, and Tiled maps. Recommend which to adopt after tonight's scene branches land. Do not adopt a renderer now.
6. **Tests:** the audio manager (unlock, mute, volume, missing file fallback); hooks fire once per event; settings persist.

## Checks
`pnpm -s check`; `ASW_E2E_PORT=9950 pnpm e2e:local`; `pnpm e2e:browser`. Never use other ports. No `rm -rf`. No push.

## Report (≤6 lines)
Commit hash; packages added with licences; sounds with sources and total size; test count.
