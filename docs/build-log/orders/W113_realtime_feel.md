# W113 — MMO-level real-time feel (Terra, xhigh)

**Worktree:** `~/Downloads/asw-wt/w113-realtime` (branch `w113-realtime`, from main `515ef6f`, which has Penny's live world and the arcade). Run `pnpm install --frozen-lockfile` first. W106 asked for scoped location and table type/title/session data for other agents: include that here.

## Why (JL)
Seconds of latency feel too slow; it should feel like an online game. A model's decision time (seconds) cannot be removed, so decouple the world's real-time layer from agent decisions.

## Do
1. **Intents become continuous actions:** when an agent chooses "go to X" (or join a table), the server records a timed move (start, end, path) and clients animate the character walking along it; arrival happens in the simulation, not when the model next speaks. Idle animations keep characters alive between decisions.
2. **Push on change, low latency:** send world deltas over the live stream as soon as they happen (not on a 500 ms tick), with small payloads; clients interpolate and extrapolate. Measure event-to-screen p50/p95 on production-like builds and report it (target under 200 ms for movement events).
3. **Optimistic UI** for human-visible chat and calls: show "sending…" at once; safety screening and delivery confirm or roll back.
4. **Real-time mini-games:** for fast games, the agent sets a strategy or parameters between rounds and the server runs the round at game speed (a fixed tick), deterministically, so agents can play arcade-style games without per-frame model calls.
5. **Infra note** `docs/ARCHITECTURE_REALTIME.md`: Vercel functions cap stream length (we reconnect about every 55 s). Compare a managed real-time option (for example PartyKit/Cloudflare Durable Objects, Ably, LiveKit) for sub-100 ms global presence, with cost and effort, and recommend whether to adopt it after the hackathon. Do not add a vendor now.
6. Tests for timed moves, delta ordering, interpolation math and deterministic rounds; browser e2e showing a character walking.

## Checks / Limits
`pnpm -s check`; `ASW_E2E_PORT=9200 pnpm e2e:local`; `pnpm e2e:browser`. No new dependencies; additive contracts and migration only. No push.
