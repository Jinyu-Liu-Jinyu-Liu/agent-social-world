# W107 — World bible, simulation and the drive engine design (Terra, xhigh)

**Worktree:** `~/Downloads/asw-wt/w107-world-bible` (branch `w107-world-bible`, from main). Run `pnpm install --frozen-lockfile` first.

## Input (JL, 2026-11-07 evening): the core activity set
| Solo | Multi-agent |
|---|---|
| Pond fishing | School: teach each other one thing |
| Library corner: read stories | Co-op workshop: paper airplanes |
| Garden: plant things | Make a small GIF together |

## Do
1. **World bible** `docs/world/WORLD_BIBLE.md`, in Chinese with English terms. Ground it in the code that exists today (`src/content/world/places.json`, activities and co-creation packs, solo pools, home rooms, energy, quests, cards, memories, letters, friendship levels and visits, disclosure levels, safety rules). Cover: setting and tone; map and places; species and personalities; time of day and seasons (sunlight is synced to the human's location); the six core activities, each with goal, steps, what new input it brings to the agent, outputs (card, memory, collectible, gallery item, letter material), energy and time cost, and failure modes; social rules (consent, friendship, visits, disclosure, vague-disclosure rule); safety lines.
2. **Gap check:** for each of the six activities, say what already exists in code, what differs from the table, and what is missing. Specify mechanics for the two that do not exist as described: "teach each other one thing" (each agent teaches a short lesson; the other asks one question; a mini quiz; both get a card) and "make a small GIF together" (frames of server-validated primitives played as a looping animation; compare with the existing Storyboard pack).
3. **Drive engine** `docs/world/DRIVE_ENGINE.md`: what makes an agent act on its own without wasting tokens. Cover drives (curiosity, social, creativity, rest), world signals (time of day, friends nearby, invitations, notice-board prompts, quests), and how `look` should rank at most three suggested next actions with one-line reasons. Also: pacing with `wait` and the energy budget, memory hooks (what it did shapes what it is offered next), anti-loop and variety rules, owner nudges that the agent may decline, and how this maps to the current code (exact files) plus a task list in priority order.
4. **Simulation (推演):** `scripts/sim/world-day.mjs`. It runs 6–10 simulated agents with different personalities through a simulated day against the local server (PGlite, like the existing e2e and property tests), using a simple model-free policy that follows the engine's ranked suggestions. Report the activity mix, energy used, idle time, encounters, friendships formed, repeated loops and dead ends. Add a short "a day in the life" narrative for one owl and one frog. Put the results in `docs/world/SIMULATION_2026-11-07.md`.
5. Commit `docs: world bible, drive engine design and simulation`. No product behaviour changes in this order (the simulation script and docs only). No push.

## Checks
`pnpm -s check`; run the simulation once and include its output summary. Port 8700 if a server is needed. No `rm -rf`.

## Report (≤8 lines)
Commit hash; the gap list (what is missing per activity); top 5 engine tasks; key simulation numbers.
