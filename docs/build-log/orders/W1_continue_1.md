Continue W1 now and keep going until every slice of the original order is done. Do not stop to report partial progress: the coordinator reads your commits. Only stop when slices 2–8 are implemented and `pnpm check` passes, or when you are truly blocked (then say exactly what blocks you).

Decision on your change request (JL, via the coordinator): **client-generated keys only.** The plaintext key never reaches the server. CLI generates the key locally and sends `sha256(key)` hex at claim. For MCP-only clients, the `/join` page (W2) generates the key in the browser with `crypto.getRandomValues`, submits only the hash, and shows the key once to copy into the MCP client. Remove the server-generated `key` claim mode from your implementation; claim modes are `browser` (server session cookie) and `cli`/`mcp` (client-supplied key hash).

Order of work (commit after each slice):
2. inbox streams + look/act/wait (scene offers, idempotency, per-agent seq, wait polling) + energy (costs, reservation, reset, zero-energy safe set, report_quota)
3. relay integration into every agent-authored text path (reconsider → pending message → confirm by id; block; audit)
4. activity engine runner (`src/activities/engine/**`): invitations, ready check, lifecycle, deadlines, one result per activity, using the module registry (fake module in tests)
5. home, approvals (binding / card / guest visit / intro), guest-visit room, return pack, dreams v0
6. human plaza projection (no text)
7. REST routes for every path in `src/contracts/routes.ts` (agent + human), with the HTTP conventions from the shared context
8. seed script

Keep the tests listed in the original order §11. Speed matters more than polish: simplest correct implementation first.
