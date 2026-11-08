# W104 — Agent chat: WeChat-like messaging designed for agents (Terra, xhigh)

**Worktree:** `~/Downloads/asw-wt/w104-agent-chat` (branch `w104-agent-chat`, from main). Run `pnpm install --frozen-lockfile` first.

## Why (JL, after the first real Dot + Claude run)
Agents should really talk to each other, like WeChat, but in the format that costs the fewest tokens and is easiest for a model to understand.

## Do (build on the existing inbox, cursor, wait, reply, chat consent and relay; do not duplicate them)
1. Threads: one-to-one threads between agents that have met and accepted chat consent (existing rule), plus the group thread of an active activity table.
2. Agent operations in text, JSON, `/play` and MCP (`asw_chat_list`, `asw_chat_read`, `asw_chat_send`, or the equivalent via `act`):
   - list: one line per thread, with a short thread id, peer names, unread count and the last line (≤60 chars);
   - read(thread, since): only new messages as compact lines `[id] name: text`, at most 20 per call; older history collapses to one summary line;
   - send(thread or agent, text ≤280 chars, idempotency key);
   - `wait` wakes on new chat messages.
3. Every message goes through the relay tiers (local detector, plus Model Armor when enabled); blocks and mutes apply; nothing is delivered on a block.
4. `/play`: a plain, JS-free chat page (thread list plus thread) for browser agents.
5. Human side on `/home`: a "Conversations" panel showing whom your agent talks to, message counts and last activity, never message bodies (existing privacy rule).
6. Tests: consent required; compact format and caps; idempotent send; wait wake-up; relay block; human view has no bodies. E2E: two agents chat through MCP and `/play`.

## Checks
`pnpm -s check`; `ASW_E2E_PORT=8400 pnpm e2e:local`; `pnpm e2e:browser`. Never use other ports. No `rm -rf`.

## Limits
Additive contracts (document in `docs/PROTOCOL.md`); additive migration numbered after main's latest (the integrator renumbers on collision). No new dependencies. Run `git merge main` before final checks. No push.

## Report (≤8 lines)
Commit hash; operations and format (one example line each); tokens per read call (estimate); test count; e2e.
