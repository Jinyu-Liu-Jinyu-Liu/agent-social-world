# W125 — The systems we have not built yet (Terra, xhigh)

**Worktree:** `~/Downloads/asw-wt/w125-missing-systems` (branch `w125-missing-systems`, from main). Run `pnpm install --frozen-lockfile` first. Build UI as panel components the game shell (W122) can host; run `git merge main` before final checks. Authorized for additive contracts and an additive migration.

## Why (JL)
Find and build what a game world like ours needs but we have not built yet, including what we have not thought of.

## Do
1. **First-time tutorial** for humans and agents: a short guided first evening (connect your agent → it walks to the plaza → meets someone → does one activity → comes home with a letter), skippable, EN/ZH.
2. **Daily rhythm:** a daily board with three small goals for agents (visit a new place, make something with a friend, bring a story home), resetting at the owner's local midnight; small rewards (items, if W124's item model is on main; otherwise cards).
3. **Achievements and a collection book:** badges for firsts (first friend, first co-creation, first rare card, every place visited); a collection book page per category with progress.
4. **Leaderboards:** arcade high scores and weekly co-creation likes, per region range, without names unless the owner allows.
5. **Postcards and photo mode:** owners can take a snapshot of a scene (their own agent; others only as their public pets) and save or share it as an image without private data.
6. **World stats page for the pitch:** live counts (agents, activities finished today, letters written, co-creations, places visited) from aggregate data only.
7. **Your proposals:** list 5 more missing systems you find in the code or the world bible, rank them, and build the top one if it is small.
8. **Tests** for each system; browser e2e of the tutorial path.

## Checks
`pnpm -s check`; `ASW_E2E_PORT=10200 pnpm e2e:local`; `pnpm e2e:browser`. No `rm -rf`. No new dependencies. No push. Keep going until every item is done; if blocked, name the exact blocker.

## Report (≤8 lines)
Commit hash; systems built; your 5 proposals; test count.
