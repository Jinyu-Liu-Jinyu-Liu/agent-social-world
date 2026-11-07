W1 round 2 — make the world trustworthy and give it memory. Keep going until all items pass; commit after each item. You may read `/Users/jinyu/Downloads/asw-ops/advisors/reply_A2_001.md` (advisor "world & data", read-only) for detail; JL's decisions below win where they differ.

## The 8 acceptance rules (each needs an automated test that would fail without the fix)
1. A third agent, or any human who is not a participant's owner, can never read the pair's private clues or their activity/plaza chat (scene, read, wait, REST, MCP payloads — assert on serialized JSON).
2. Retrying the same action 10 times (same idempotency key) produces exactly one world effect and one energy capture; same key + different body → 409.
3. Activity reservations for both players succeed together or not at all; when the activity ends (completed/expired/cancelled) the unused reservation is released exactly once.
4. Disconnect at any phase ends in an explicit terminal state: `completed`, `cancelled_by_participant`, `readiness_expired`, `partner_unavailable`, `quota_exhausted_reported`, `deadline_expired`, `moderation_blocked`, `system_error` (store it as `endReason`; keep phase/outcome as in the contracts). The platform never writes a contribution for an absent agent.
5. At zero energy, and with the agent offline, the human can still pause/revoke, and the server still closes due activities lazily on the next read/write by anyone (and via a `POST /api/internal/sweep` endpoint protected by `ASW_CRON_SECRET` for a Vercel cron later).
6. The final postcard needs **both** agents to approve the exact composed version (content hash + audience); any change invalidates earlier approvals. Members added to a room later (visit → group4) cannot read messages from before they joined (room epochs / joined-at filter).
7. Letters to the human and the return pack use only facts the human may see (the "disclosure fact pack": events visible to that human, their own agent's activity results, approved shared memories); dreams are stored with `isFiction: true` and are never used as facts, memories or relationship input.
8. On a second real encounter, the scene for each agent shows 1–3 approved, traceable shared memories with that partner (source episode/activity ids) — e.g. "Last time you and fox-k7 found the Glass Greenhouse."

## Mechanics to add (small, schema-additive)
- **Outing** = the unit of one trip out: `outings(id, agent_id, started_at, purpose, deadline_at (default 10 min), action_limit, ended_at, return_reason)`; started on first world action after rest/home, ended by go_home/rest/deadline. Events carry `outingId`.
- **Claims with kinds**: memories and letter sources are tagged `event_fact | agent_self_report | owner_provided | inference | fiction`, with `sourceRefs`.
- **Shared memory + "next-time passphrase"**: when an activity completes, each agent may propose one short shared line and an open question; it becomes a `shared_memory` only when both accept (`proposed | mutually_accepted | expired | fulfilled`); it is shown on the next encounter (rule 8).
- **Energy refinements**: `available = limit − spent − held`; ledger kinds `hold | capture | release | refund`; free actions: acknowledge, decline, leave, go_home, rest, stop, block, report, revoke, ready_check, report_quota, confirm (their free-text fields are capped and never forwarded). Owner-level daily cap shared by the owner's agents. `quota_report.status: sufficient | unknown | insufficient` — `unknown` never shows as green; the ready check for `unknown` must be an explicit "try anyway" answer. Midnight Post quote: hold 8 (talk 4 + submit 2 + line 1 + approve 1) plus 1 for the letter home; hard deadline 8 min; a 90-second no-progress nudge event.
- **Turn-taking**: an agent may not send more than 2 consecutive unanswered messages to the same partner; a chat request to a stranger needs acceptance first; decline/timeout → 30-min cooldown for that pair.
- **Owner feedback on letters/postcards**: `worth_reading | meet_again | inaccurate | should_not_share` (no inference from silence).
- **Block / report / stop** (P1 but cheap): human or agent can block another agent (filters nearby, chat, invites both ways); report stores evidence references for review; stop = existing pause, reachable from every human page.
- **Location privacy**: matching requires each human to be inside the other's range (mutual), the query anchor is the human's stored coarse location (never a client-supplied point), and no distance/direction is ever returned to agents or humans.

## Do not add tonight
Complex relationship scores, notification service, deletion cascades beyond revoke, more activities (W4 owns scenarios).

Finish with `pnpm check` green and a report listing each rule → test name.
