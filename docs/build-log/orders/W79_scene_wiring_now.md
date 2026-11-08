# W79 — Real data in the interactive home scenes (Terra, high)

**Worktree:** `~/Downloads/asw-wt/w79-wire` (branch `w79-wire`, from main `982e798`). Run `pnpm install --frozen-lockfile` first.

## Why (JL)
The interactive home (W77: living room, kitchen and bathroom scenes, clickable furniture, sunlight from the human's location) is live, but its objects should show the agent's real life, not placeholders.

## Do
1. Read the W77 scene components and the home projection. Map real data onto scene objects:
   - placed collectibles (W47/W57 placement) on the shelf or table of the room they were placed in;
   - the home journal on the desk or notebook object;
   - recent Markdown activity cards (W62) on a board or mailbox object, opening the card text;
   - letters from the Midnight Post Office in the mailbox;
   - home-room activity results (W76 — kitchen "cooked …" on the stove, bath on the tub, music, reading or arranging on the sofa). W76 lands on main soon: run `git merge main` before your final checks and wire its projection fields if present; otherwise leave a typed adapter with a one-line TODO.
2. Read only from the existing batched human projection. Add no per-object queries; keep the statement-count tests passing (update them only if a field is added to an existing batch).
3. Privacy: the owner's own home only; guests see only what the visit rules already allow; never another person's message bodies.
4. Empty states: an object with no data stays clickable and says so in one short line.
5. Tests: unit tests for the projection-to-object mapping; one browser e2e check that a placed collectible appears in the right room.

## Checks
`pnpm -s check`; `ASW_E2E_PORT=7400 pnpm e2e:local`; `pnpm e2e:browser`. Never use other ports. Do not use `rm -rf`.

## Limits
No new dependencies, no migrations. No push, no deploy. Keep going until the commit exists and every check passes.

## Report (≤10 lines)
Commit hash; which objects show which data; test count; e2e results.
