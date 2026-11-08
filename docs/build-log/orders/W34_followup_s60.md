Round s60 (urgent: JL wants this live as fast as possible). Parallel pushes kept conflicting with each other, so you merge the rest once, together.
Start clean: abort any half-finished merge from your stopped round, then `git fetch origin && git reset --hard origin/main` (everything you already logged as OK is on main or listed below).
Merge these in order, resolving each conflict so both behaviors stay; game shell, place scenes and Opus art from main stay; migrations become one forward-only sequence (renumber, prove fresh and forward once at the end):
1. `aacebbe` immersive full-screen (skip if already on main)
2. `6b1148a` from `w165-ui-art` (Opus UI art: pixel HUD, panels, icons)
3. `dd87fdf` compatibility fixes
4. `f39af4d` souvenir pictures in letters and cards
5. `0d6b408` four-party meeting
6. `bf1d129` e2e against a production build
Then check `~/Downloads/asw-ops/runs/` for finished work in W163 (Penny shop), W131-f3 (Web Push), W166 (state log), W160-f1 (QA): merge the branch heads of those whose `status` is rc=0 and whose report says checks passed.
Gate: `pnpm -s typecheck`, `pnpm -s lint`, `pnpm -s build`, focused tests for files with conflicts. Skip the full e2e. Append `STEP 60 OK <full hash> <short list>` to the integration log as soon as the first six are in and green (the script pushes it); then do the later finished branches as `STEP 61`, `62`.
Report ≤5 lines.
