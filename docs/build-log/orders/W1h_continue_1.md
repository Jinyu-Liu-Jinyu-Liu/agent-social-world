Continue W1h — keep going until the whole order is done; do not stop to report partial progress.

Decisions (JL via the coordinator):
- You may make **minimal compile fixes** in W1-owned files so the tree typechecks after the merge (e.g. add `energyCharged: 0`/the real charge to `ActionResult` objects in `world.ts`, add `status` to quota reports in `energy.test.ts`). Keep each fix tiny, mark it `// W1h compile fix`, do not change W1 logic. The integrator resolves overlaps at merge.
- Dreams: the `Dream` type itself means fiction — no `isFiction` field is needed. Never turn a dream into a memory, fact, letter source or relationship input; the UI already labels dreams as fiction.
- Room history boundary: W1 adds `room_members.joined_at` (room epochs) on its branch. In your code, filter room messages by the member's `joined_at` when the column exists (read it defensively); mark the late-joiner test `it.todo` with a note — it will be enabled after merge.
- Do not write logs outside the worktree (use `.e2e/` or the worktree root, gitignored).

Then do every remaining item of your order: Home projection, approvals, guest visit (room + human messages + RoomMessagesPage), letters (write_letter, read route, disclosure fact pack, return pack), dreams v0, feedback, block/report, settings, seed, all `/api/human/*` routes for these, and the tests. Commit after each item. Finish with `pnpm check` green.
