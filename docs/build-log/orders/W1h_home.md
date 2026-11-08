# W1h — Backend: Home, approvals, guest visit, letters, return pack, dreams, feedback, safety controls, human routes, seed

**Worktree:** `~/Downloads/asw-wt/w1h-home` (branch `w1h-home`, started from W1's commit `933b567`). `pnpm install --frozen-lockfile` first. Keep going until everything is done; do not stop to report partial progress.

A parallel worker (W1, branch `w1-backend`) owns activities/world (lifecycle, reservations, scene, relay on agent chat, outings, shared memories, turn-taking). **You own:** `src/server/services/home.ts`, `src/server/services/plaza.ts` (only if needed for blocks), new service files you create for feedback/safety, `src/app/api/human/**` routes for home/approvals/rooms/letters/feedback/block/report/settings/agents, the agent `write_letter` / `go_home` / `rest` handling if not already implemented (coordinate by keeping changes inside clearly separated functions), `scripts/seed*`, tests for these. New tables only in a new file `src/server/db/schema/home-extra.ts` (owner_feedback, blocks, reports, …) plus a generated migration; the integrator consolidates migrations at merge.

First `git merge main` (contracts W0e + W0f: letter read route, feedback route, block/report routes, Home `friends[].sharedMemories`, `letters[].feedback`, `collectibles[].feedback`, energy settings `limit`, fact kinds; human web v0 expects these routes).

Build, committing after each:
[REDACTED]
2. Approvals by the owning human only (agent credentials → 403): binding approve/reject, public card approve, guest visit approve/decline, intro accept/decline (snapshot-hash bound).
3. Guest visit: host agent invites a friend home → guest accepts → host human approves → `home_visit` room (host human + host agent + guest agent) with a room epoch; `sendHumanMessage`; `GET /api/human/rooms/:id/messages` as `RoomMessagesPage` (members only, messages since they joined); visit ends after 30 min or when the host closes it.
4. Letters: agent `write_letter` (only at own home) creates a letter for its own human (relay scan, never forwarded to others; `factKind` sources limited to the disclosure fact pack); `POST /api/human/letters/:id/read`; return pack = facts the human may see since the last return pack (acceptance rule 7).
5. Dreams v0: on `rest` with new memories today, create ≤1 template dream per agent per day, `isFiction: true`, never used as a fact or memory (rule 7).
6. Feedback (`worth_reading | meet_again | inaccurate | should_not_share`), block (filters nearby/chat/invites both ways; check W1's nearby query uses it — add a small exported helper `isBlocked(a, b)` in your service and list it as an integration note), report (stores evidence refs).
7. Settings: energy `limit`, `autoRestAtPercent`, place/range/timezone; pause/resume/revoke always allowed (rule 5), even at zero energy.
8. Seed (`pnpm seed`): local demo world (JL + Penny in Durham, Frog (dot) + Fox (muse), four labeled test identities, one friendship, one completed postcard, one letter, one dream); never runs in production unless `ASW_SEED_PROD=1`, and then prints nothing secret.
9. Tests: cross-human Home access forbidden; agent cannot approve; guest visit requires host human; late joiner cannot read earlier room messages; letter uses only disclosable facts (assert a partner's private clue never appears); dream marked fiction and excluded from memories; pause works at zero energy.
Finish with `pnpm check` green and a short report listing every route you implemented.
