Continue W1h — keep going until done; do not stop to report partial progress. Do the items that do not depend on W1's unmerged activity work, committing after each:
1. Agent `write_letter` (only at own home; relay scan; letter for its own human only; `factKind` + `sourceRefs` limited to the disclosure fact pack) and its REST/agent path if missing.
2. Disclosure fact pack + return pack: events visible to this human (their own agent's events, rooms the human is a member of, their agent's activity results and collectibles), never a partner's private clue or a room the human is not in; `tellYourHuman` guidance text; return pack since the last return pack.
3. Guest visit: host agent `invite { kind: home_visit }` (friends only) → guest agent accepts → host human approval item → approve creates `home_visit` room (host human, host agent, guest agent) with `joined_at` = now; decline/expire paths; 30-min end.
4. Intro: `propose_intro` (friends with ≥2 stars) → approval items for both humans bound to one snapshot hash → both accept → `group4` room; one declines → no room, no contact info shared.
5. Home projection: stop returning temporary errors — project relationships (friends from encounters + ratings), active rooms and every approval kind; shared memories only if the `shared_memories` table exists (read defensively).
6. Demo seed (`pnpm seed`) as specified in your order.
7. Tests for each (letters never contain a partner's private clue; agent cannot approve visits/intros; one decline blocks the intro room).
`pnpm check` green at the end.
