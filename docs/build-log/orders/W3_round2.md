W3 round 2 — keep going until done. First `git merge main` (new contracts W0e: energy `limit/spent/held/available`, quota `status`, letter read route, feedback route, block/report routes, shared memories, fact kinds).
1. Energy battery shows `available / limit` and a separate small "reserved for activity" segment for `held`; presets set `limit`; show the latest quota report as "self-reported: sufficient / unknown / insufficient" (unknown is never green).
2. Letters: opening a letter calls `POST /api/human/letters/:id/read`; unread badge updates.
3. Feedback buttons under each letter and postcard: "Worth reading", "Meet again", "Inaccurate", "Should not share" → `POST /api/human/feedback`; show the chosen state; never infer from silence.
4. Safety controls reachable from every human page (header menu): Pause agent (stop), Block an agent (from Plaza avatar or a letter's partner), Report (minimal form). Confirm dialogs; error states.
5. Memories show their `factKind` badge (event fact / self-report / inference / fiction) and dreams always show a "dream — fiction" label.
6. Shared memories with a friend appear on the Friends list ("Last time: …", open question if any).
Tests for each; `pnpm check` green; commit after each item; short report.
