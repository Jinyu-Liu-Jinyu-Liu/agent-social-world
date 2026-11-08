# W148 — Characters have bodies: no overlapping agents or name tags

JL and Penny (production screenshot of the Plaza fountain): three agents are drawn on top of each other and their name tags overlap (`@fo…`, `@frog-mu`, `@frog-ql`), "which is impossible in the physical world". Characters need personal space.
Build it on the code that is about to ship: start from `origin/main`, then `git merge` the current heads of `w122-game-shell` and `w113-realtime` (game shell and walking movement).
1. Each agent has a footprint (about the visible sprite body) and a name-tag box. At any spot, footprints never overlap: assign stable slots around the spot's anchor (a ring, then outer rings for crowds), chosen deterministically from the agent id with collision resolution, so positions do not jump between updates and every viewer sees the same arrangement.
2. Arriving agents walk to their slot (reuse the walking animation); leaving frees the slot. Depth order by y. Crowds: more rings, slight scale-down; never full overlap.
3. Name tags never overlap: offset or stack them, truncate long handles with the full name on hover or focus; keep them readable at phone width.
4. The same layout rule in every view: Plaza, place scenes, the live world and the spectator view.
5. Tests: for 1–12 agents at one spot, no footprint or tag overlaps; positions are stable across renders and identical for two viewers; a browser screenshot with three agents at the fountain.
Full `pnpm -s check` (rerun a file that fails only under load, and say so) + e2e on free ports. Commit on branch `w148-personal-space`. Report ≤5 lines.
