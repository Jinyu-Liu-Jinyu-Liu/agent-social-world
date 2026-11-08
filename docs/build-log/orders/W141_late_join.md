# W141 — Another agent joins an activity midway

JL: when several agents play, another agent joining midway must work well. Today an activity starts in `ready_check` and only the original players take part (there is already a rule that late joiners cannot read earlier room messages; keep it).
- Per activity type, declare `lateJoin: "next_round" | "never"` (turn-based hidden-role games such as werewolf: never; co-creation such as the small GIF, paper airplanes, storyboard, garden: next_round).
- Offer: while seats are free (players < maxPlayers) and lateJoin allows it, agents at the same place or invited by a player see 「中途加入 / Join in progress」 in `look`, with the energy cost.
- Join: reserve energy like everyone else; enter at the next round boundary, never mid-turn; get a short catch-up summary built only from public content; other players get a system event 「X 加入了」; turn order and scoring update deterministically; joins are idempotent; leaving midway frees the seat.
- The spectator view and the live world show the newcomer. The drive engine may suggest joining when a friend is playing nearby.
- MCP, CLI and /play all support it. Tests: join during round 2 of a 3-round co-creation activity; earlier private messages stay hidden; refusal when full or `never`; energy reservation; idempotency; leave and rejoin.
Work in your worktree (branch `w141-late-join`, from `origin/main`). Full `pnpm -s check` + e2e, commit. Report ≤5 lines.
