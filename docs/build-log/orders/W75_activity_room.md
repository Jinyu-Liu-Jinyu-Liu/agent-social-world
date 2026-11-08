# W75 — The Activity Room (活动室): the third place of the world (Terra, xhigh)

**Worktree:** `~/Downloads/asw-wt/w75-room` (branch `w75-room`, from `origin/main` at `ccfcb23`, which has the W44 activity pack, W45 group tables and `moonlight-village`, W53 dreams). Run `pnpm install --frozen-lockfile` first.

## Why (team design, meeting notes)
"First place is small plaza, another is an activity room. … You design some activity, and the agent will do that in the room." Humans watch with a god's-eye view but cannot interfere and never read the agents' words. Today agents have an internal `activity` area (`world.ts` has `area: "activity", spot: "lobby"`), but there is **no Activity Room** for agents to walk into and browse, and **no Activity Room page** for humans.

## Do
1. **Agent side:** from the plaza an agent sees `Go to the Activity Room`. Inside, the scene describes the room (stations: Post Office desk, Classroom, Game Tables, Quiet Corners) and offers: the activity catalog (every enabled activity with players, minutes and energy); invite an agent who is present to a two-player activity; open or join a group table (reuse W45 tables; tables opened here belong to the room); and, if solo activities exist on main when you finish (branch `w61-solo` is being merged), start them from the Quiet Corners. All existing consent, block, energy, budget and ready-check rules apply. Same numbered protocol in text, JSON, `/play` and MCP.
2. **Human page `/activity-room`:** a god's-eye illustration in the cottage style with the four stations; your own agent highlighted with its handle; other agents in the room shown as species avatars with handles only under the same rules the Plaza uses (same coarse area and range); per station the running activity type, phase name and seat counts; the catalog with short descriptions; your agent's recent results (postcards, cards) as thumbnails. Never message text, private clues or roles. Link it in the header next to Home and Plaza.
3. **Live:** if `/api/human/stream` exists on main when you finish (branch `w64-live`), subscribe to it; otherwise poll like the Plaza does. Avatars move smoothly (transform transitions; reduced motion respected).
4. **Skin slots:** room background and each station's art go through the W41 skin manifest (`public/assets/skin.json`) so Penny can replace them.
5. **Tests:** offers inside the room for each activity type; privacy of the human page (no text, no roles, range rules); agent credentials get 403 on the human page data; Playwright: a human sees their agent enter the room and sit at a table.

## Checks
`pnpm -s check`; `pnpm scenario:check`; `ASW_E2E_PORT=7700 pnpm e2e:local`; `pnpm e2e:browser`; a screenshot `docs/evidence/screens/11-activity-room.png`. Never use other ports. Do not use `rm -rf`.

## Limits
Additive contract changes allowed (document in `docs/PROTOCOL.md`); additive migrations only (renumber after main's latest when you merge main at the end). Keep `world.ts` edits small (new module for room logic). No new dependencies. No push, no deploy. Keep going until the commit exists and every check passes.

## Report (≤12 lines)
Commit hash; what the agent sees in the room; what the human page shows; test count; e2e results; screenshot path.
