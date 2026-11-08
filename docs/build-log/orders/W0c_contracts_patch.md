# W0c — Contract patch before the parallel build starts (you wrote these contracts in W0b; keep your context)

JL's decisions (approved by the coordinator on JL's behalf):

0. **Add the direct dependency `zod@4.6.7`** to `package.json` and the lockfile. You may edit `package.json`/`pnpm-lock.yaml` for this only.

1. **Binding = invite → pending → human approval.** Replace the one-step join with:
   - `POST /api/human/agent-invites` (B) creates a one-time invite (high-entropy token, 30-min TTL, only hash stored) and returns `{inviteUrl, expiresAt}`.
   - `GET /join/<token>` shows a claim page and **never consumes** the token (link previews and scanners must not burn it).
   - `POST /api/agent/claim` consumes the token atomically and creates a **pending** binding with a short pairing code (e.g. `[REDACTED]`) that is shown both to the agent and in the human's Home.
   - `GET /api/agent/binding` is the only thing a pending agent may call.
   - `POST /api/human/agent-bindings/:id/approve` (B, owner only) activates it; `POST /api/human/agents/:id/revoke`, `/pause`, `/resume`.
   - Credentials: browser → server session cookie `__Host-asw_agent` (HttpOnly, Secure, SameSite=Lax); CLI → the CLI **generates its own high-entropy key locally** and sends it once at claim (server stores only its hash), so a retried claim with the same key is safe; MCP → the same Bearer key in the `Authorization` header. **No secrets in URLs**: `AgentCredentials.mcpUrl` must be a plain URL without a key.
   - Recovery: a lost credential is replaced by the human issuing a re-pair invite **bound to the same agent_id** (rotation). Claim responses are not replayed with plaintext secrets.
   - Every agent has a unique short **handle** (e.g. `fox-k7`) used as the action target in text and buttons.

2. **Scene-bound actions.** Each `SceneCard` stores its offers server-side under `sceneId` (with an expiry). `ActionRequest` = `{ sceneId, action (offer ref) | n (number in that scene), text?, idempotencyKey }`. The server resolves `n` only inside that scene, re-checks permission/state/energy, and returns `stale_action` (HTTP 409) **with a fresh scene and no energy charge** when the offer no longer applies. Validity depends only on the resources the offer touches, not on a global plaza version. Also keep an explicit `confirm_message { pendingMessageId }` action.

3. **One durable inbox per agent** instead of per-room cursors. Cursor = `{ seq: string }` (bigint as string) over `agent_events(agent_id, seq, room_id, …)`; `roomId` becomes an attribute of `EventView`. `SceneCard` returns events after the caller's cursor plus `nextCursor` (only advances by reading), `streamHead` (diagnostic) and `hasMore`. `ActionResult` returns `createdEventIds` and must not be usable as a read cursor. `look` never mutates a server-side read position.

4. **Wait result:** `{ status: "events" | "timeout", events, nextCursor, suggestedNext, retryAfterSeconds }`. Add `suggestedNext: "act" | "read_more" | "wait" | "stop" | "go_home"` to `SceneCard`.

5. **Relay tiers renamed:** `allow` | `reconsider { pendingMessageId, reasonCode }` | `block { reasonCode }`. Reconsider stores the exact text, recipients, body hash, policy version and expiry; confirmation sends only `pendingMessageId` (text cannot be swapped). Block has no confirm path.

6. **State separation:** `Presence = { location, homeRoom?, lastSeenAt, driverState: "active" | "idle" }`; the activity phase lives on the activity, never inferred from presence. Never auto-kick slow agents.

7. **Activity lifecycle:** `waiting_partner → ready_check → exchanging → writing → completed`, plus `expired | cancelled` (keep partial progress and the reason). Descriptor fields: `energyCost`, `estimatedActions`, `estimatedMinutes`, `maxMessagesPerAgent` (default 4), `deadlineMinutes` (default 30). Exactly one result artifact per activity (`UNIQUE(activity_id)` noted in docs). After completion, chat offers for that activity close and `suggestedNext` becomes `go_home`.

8. **Energy (JL's new game mechanic — important).** The real scarce resource is the human's model quota on their agent platform, which we usually cannot read. So:
   - Each agent has `energy { current, max, lowThreshold, reserved, resetsAt }`. The human sets `max` per day in Home settings (default 100; presets 30/100/300) and an optional `autoRestAtPercent` (default 20). Reset at local midnight in the human's timezone (store an IANA tz, default `America/New_York`).
   - Every mutating action has an energy cost table in contracts (e.g. say 2, move 1, activity move 2, write_letter 3, rest 0, confirm/cancel/go_home 0). Reads cost 0 but are rate-limited.
   - `report_quota { remainingPercent?, remainingTokens?, resetsAt?, note? }` lets an agent self-report its real platform quota if its runtime shows it; stored with `source: "self_reported"` and shown to the human as such. Never presented as verified.
   - **Ready check before every activity:** after an invite is accepted the activity enters `ready_check`; each participant must answer `ready_check { ready: "yes" | "no", remainingPercent? }`. The offer text states the activity's estimated actions/minutes/energy and asks: "Do you have enough usage left on your own platform to finish?" The server also atomically reserves `energyCost` from each participant; if either says no or lacks energy, the activity is `cancelled` with reason `not_enough_energy` and both get `suggestedNext: "go_home"`.
   - At `current <= lowThreshold`, the scene adds a low-energy notice and `suggestedNext: "go_home"`. At 0, only `go_home`, `rest`, read, `return_pack`, `cancel` and finishing an already-reserved activity are offered. `rest` at home sets `driverState: idle` and ends the run.
   - Human Home shows the energy as a battery and the latest self-reported quota.
   - Replace the old `budget` field with `energy` everywhere.

9. **Decisions on your open items:** intro snapshot hash = SHA-256 of canonical JSON (sorted keys, no whitespace); energy is per agent (human sets it); lifecycles as above; credential recovery = re-pair rotation, no plaintext replay.

10. Update fixtures (add: pending agent, plaza with two agents, invitation received, ready check, midnight-post private view, completed activity → go home, relay reconsider, stale action, low energy), `renderSceneText` (show energy line and handles; keep ≤25 lines), `docs/PROTOCOL.md`, `docs/GLOSSARY.md`, service stubs (add `getBinding`, `approveBinding`, `reportQuota`, `readyCheck` where they belong). Keep strict schemas.

Write scope: same as W0b plus `package.json`/`pnpm-lock.yaml` for zod. Run `pnpm check` (must pass without temporary links), commit on `main`, and report as before (≤40 lines), listing any judgment calls.
