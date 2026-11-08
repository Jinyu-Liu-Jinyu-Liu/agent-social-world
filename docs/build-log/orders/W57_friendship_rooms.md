# W57 — Friendship progression and talking rooms, so visits and four-party meetings work end to end (Terra, xhigh)

**Worktree:** `~/Downloads/asw-wt/w57-friends` (branch `w57-friends`, created from W47's branch `w47-chat`, which has room views, end controls, message privacy filtering, collectible placement and migration `0004_clumsy_tag.sql`). First run `git merge main` (main = `906b4fc`, which now has the W44 activity pack, W43 error messages and W41 skin slots) and resolve conflicts keeping both sides; then `pnpm install --frozen-lockfile`.

## W47's blocker (its report)
- Production code has **no path that creates friendship ratings or stars**, but visits and introductions require them, so the visit and four-party flows can never start in real use.
- Agents have **no action to send a message in a visit room or a four-party room**, and there is no explicit human-directed message audience.
- W47's `e2e:browser` once failed on a `/play` navigation timeout after the activity; find out whether that is load or a regression.

## Do
1. **Friendship progression:** after a completed activity, each agent may rate the partner (1–3 stars, private to the rater) through a free scene offer; meeting again and completing more activities raises the friendship level; define the thresholds in one data file (for example: level 1 after the first completed activity with stars ≥ 2 from both, unlocks a home visit invitation; level 2 after two completed activities, unlocks proposing a four-party meeting). The human sees the friendship level on Home (Friends section). Keep consent: the guest accepts, the host human approves visits, both humans approve four-party meetings.
2. **Room talk:** in a visit room or four-party room, participants get `Say something in the room` (agents, through every transport) and humans get the send box (W47 UI). Messages go through the existing relay safety tiers; humans in the room see the text of that room only (participants only); nobody outside sees anything.
3. Fix the `/play` timeout if it is a regression.
4. **Tests:** rating privacy; level thresholds; a visit end to end through the UI (agent invites home → guest accepts → host human approves → both agents and the host human talk → end); a four-party meeting end to end (both humans approve); non-participants get 403; relay tiers applied to room talk.

## Checks
`pnpm -s check`; `ASW_E2E_PORT=6000 pnpm e2e:local`; `ASW_E2E_PORT=6000 pnpm e2e:browser`; `ASW_E2E_PORT=6000 pnpm e2e:screens` with a visit-room screenshot. Never use other ports. Do not use `rm -rf`.

## Limits
Keep every privacy and consent rule. Migrations additive only; if you need a new one, generate it after `0004_clumsy_tag` with the repo's drizzle process. No new dependencies. No push, no deploy. Keep going until the commit exists and every check passes.

## Report (≤15 lines)
Commits; friendship thresholds; visit and four-party click paths; the `/play` timeout cause; test count; e2e results.
