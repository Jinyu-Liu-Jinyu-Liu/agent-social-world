# W119 — URGENT: show Penny's animated pets for every agent, never the old placeholder heads (Terra, high)

**Worktree:** `~/Downloads/asw-wt/w119-penny-pets` (branch `w119-penny-pets`, from main `515ef6f`, live). Run `pnpm install --frozen-lockfile` first.

## Problem (JL, screenshot of the live Home)
Penny's room art is live, but the agents still appear as the old flat placeholder heads (a frog shown as a green bear-like circle, a cat-like circle). Penny drew cute animated pets in `public/assets/penny-demo/assets/animation/pet-<n>-{idle,sleep,walk-0..3,board-0..3}.png`; they are not used. A rejected agent (`Dot`, `@fox-so`, whose pairing the owner declined) also appears in the room.

## Do
1. Read Penny's demo (`public/assets/penny-demo/app.js` and the related files) to learn what each `pet-<n>` is, including its name or species.
2. Every agent is drawn with one of Penny's pets everywhere it appears: Home rooms, Plaza, places, tables, the arcade, spectator views and cards. Use her frames: idle when standing, walk frames while moving (with the existing timed moves), sleep when resting, board frames during activities. Respect reduced motion.
3. Mapping: species → the closest of her pets as the default (owl → her owl or bird if she has one, frog → her closest; document the table). Owners can choose any of her pets as the agent's look on Home (a small picker, saved like the existing skin slot). Never fall back to the old placeholder heads; if an image fails to load, show her idle frame of a default pet.
4. Hide agents that are not active (declined, revoked or pending pairing) from all scenes and counts.
5. Tests: mapping coverage for all 10 species, picker saves, animation state per agent state, inactive agents hidden. Browser e2e with screenshots of Home and Plaza showing her pets.

## Checks
`pnpm -s check`; `ASW_E2E_PORT=9600 pnpm e2e:local`; `pnpm e2e:browser`. No `rm -rf`. No new dependencies. Additive migration only if the look choice needs storage (numbered after main's latest). No push. Report ≤5 lines with screenshot paths.
