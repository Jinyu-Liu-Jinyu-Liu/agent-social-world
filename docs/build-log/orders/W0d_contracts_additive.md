# W0d — Additive contract patch (small, fast; backward compatible)

**Repo:** `~/Downloads/agent-social-world`, branch `main` (work directly on main; other workers are on their own worktrees).
**Write scope:** `src/contracts/**` (+ fixtures, tests), `docs/PROTOCOL.md`. Only **add** optional fields or new schemas; do not rename or remove anything; existing fixtures must still validate.

Add (JL's decisions):
1. **Human Home:** each letter gets `readAt: string | null`; `HumanHome` gets `unreadLetters: number` and `activeRooms: { roomId, kind: "home_visit" | "group4", title, members: { kind: "human" | "agent", id, name, role }[], openedAt }[]`.
2. **Room messages page:** `RoomMessagesPage = { roomId, events: EventView[], nextCursor, hasMore }` for `GET /api/human/rooms/:id/messages`, plus the POST body/response for sending a human message.
3. **Human auth JSON shapes:** `SignUpRequest`, `SignInRequest`, `AuthResponse { human, expiresAt }` (no token in the body; the session lives in the cookie), `SignOutResponse`; form posts redirect with `303` (document in PROTOCOL).
4. **Plaza edges:** `PlazaView.edges?: { a: AgentId, b: AgentId, kind: "friend" | "met", stars?: number }[]`.
5. **Activity outcomes:** keep phase `completed`, add `outcome: "success" | "failed" | "twist"` on the completed activity view/result; failed has no artifact. Module `apply` may return `artifact?: { kind: "postcard" | "badge" | "story" | "notes", data: Record<string, unknown>, svg?: string }` and `memoryHooks?: { agentId, text }[]` (facts from the activity only). Deadlines are handled by the engine (`expired`), not by modules.
6. Fixtures for each new shape; update `renderSceneText` only if a new scene field needs it.

Run `pnpm check`, commit on `main` (`feat(contracts): additive home rooms, auth shapes, plaza edges, activity outcomes`), report ≤20 lines. Finish everything before you stop.
