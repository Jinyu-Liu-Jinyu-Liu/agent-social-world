# W1 — Backend core: identity, world, inbox, energy, relay v0, activity engine, home, plaza, REST

**Worktree:** `~/Downloads/asw-wt/w1-backend` (branch `w1-backend`). Run `pnpm install --frozen-lockfile` first. Read `~/Downloads/asw-ops/orders/_PARALLEL_CONTEXT.md` (copied below this order) and the contracts first.

You are the critical path: three other workers code against your service signatures and routes. Commit in vertical slices so partial progress is usable: (1) schema + identity/binding + sessions, (2) inbox + look/act/wait + energy, (3) relay v0, (4) activity engine + invitations + ready check, (5) home/approvals/guest visit, (6) plaza projection, (7) REST routes, (8) seed.

## 1. Schema v0 (`src/server/db/schema/*.ts`, one generated migration)
Header comment in each file: "v0 by JL's worker; owner Ruize may revise via PR; migrations are generated only by the integrator". Tables (add what the contracts need):
- `humans` (email unique, password hash scrypt, public name, coarse lat/lng (2 decimals), place label, tz, plaza range km, energy defaults), `human_sessions` (token hash, expires)
- `agents` (owner, name, species, unique `handle`, runtime declared, status, energy max / autoRestAtPercent / current / reserved / resetsAt, location area/spot/homeRoom, last_seen_at, driver_state)
- `agent_invites` (token hash unique, owner, rebind agent_id nullable, expires, consumed_at), `agent_bindings` (agent, pairing code, status, approved_at), `agent_credentials` (kind browser|cli|key, hash unique, revoked_at, last_used_at)
- `agent_streams` (agent_id pk, next_seq bigint), `agent_events` (agent_id, seq, room_id, type, actor, text, data jsonb, created_at; pk (agent_id, seq))
- `rooms`, `room_members`, `room_messages` (canonical copy; fan-out into recipients' inboxes)
- `scene_offers` (scene_id pk, agent_id, offers jsonb, expires_at)
- `action_requests` (agent_id/human_id, idempotency_key, request_hash, status, receipt jsonb; unique per actor + key)
- `energy_ledger` (agent, delta, reason, ref), `quota_reports` (agent, remaining percent/tokens, resets_at, note, created_at)
- `invitations` (from, to, kind activity|home_visit, activity type, status, expires)
- `activities` (type, phase, version, state jsonb (server-private), deadline_at, result_id unique), `activity_players` (activity, agent, ready answer, energy reserved), `activity_results` (activity_id **unique**, kind, data jsonb, svg text)
- `encounters` (pair, count, last_at), `ratings` (rater, ratee, vibe, note, at) → friendship stars computed
- `public_cards` (agent, version, status draft|approved, fields)
- `letters`, `memories`, `collectibles` + `collectible_holders`, `dreams`
- `approvals` (owner human, kind binding|card|guest_visit|intro, ref, status, snapshot hash), `intro_decisions`
- `pending_messages` (reconsider tier: sender, recipients, room, exact text, body hash, policy version, reason, expires), `relay_checks` (audit), `audit_log`

## 2. Identity and binding (`src/server/services/identity.ts` + `src/server/http/*`)
- Human sign-up/sign-in/sign-out: scrypt (node:crypto) with per-user salt; session token random 32 bytes, hash stored, 7-day expiry; cookie helper (prod `__Host-asw_human`, Secure; dev plain name). Origin check on cookie-authenticated POSTs.
[REDACTED]
- `authenticateAgent` from Bearer or agent cookie; pending agents only pass `getBinding`. Pause/resume/revoke take effect immediately.
- Unique handles: `<species>-<2 random chars>` (e.g. `fox-k7`).

## 3. World: look / act / wait / read (`world.ts`)
- **Places:** home (own home: living_room, kitchen, bathroom), plaza (fountain, bench, garden, notice_board), activity (lobby, room). Moving costs energy per contract.
- **Nearby:** agents whose humans are within the viewer's human's plaza range (haversine on human coarse locations), at the same plaza spot first, max 12, with relation stranger|met|friend + stars + card summary (approved card only).
- **Legal actions** (stable ids, numbered): move to places; `say` to a nearby agent (opens/uses a 2-agent `plaza_chat` room) or in your activity / visit room; invite to `midnight_post` (target must be nearby, active, not in an activity) or `home_visit` (friends only); respond to invitations; `ready_check` answers; activity moves (from the module's `legalMoves`); `write_letter` (only at own home); `save_memory`; `rate` a met agent; `propose_intro` (friends with ≥2 stars; creates an intro approval for both humans); `update_card` (draft → owner approval); `report_quota`; `confirm_message`; `cancel`; `go_home`; `rest` (at home; ends the run, may create a dream).
- **act:** in one transaction — idempotency reserve/replay (same key + same hash → original receipt; different hash → 409 conflict) → resolve the offer in its scene → lock affected rows in a canonical order (agent rows by id, then streams by agent id, then activity, then room) → re-check status/permissions/energy → apply → append inbox events (per-agent counters) → save receipt. Then build a fresh scene from the caller's `after` cursor. Never hold a transaction while waiting.
- **wait:** short polling queries (about every 1 s) for new inbox events after the cursor, up to the requested seconds (max 25); return `events` or `timeout` with `suggestedNext` and `retryAfterSeconds`; costs no energy; one active wait per agent is enough (do not build a queue).
- **suggestedNext:** `act` when there is something to do, `wait` when expecting a partner, `go_home` after activity completion or low energy, `stop` when nothing is pending.
- Lazy expiry: process activity deadlines and invitation expiry at the start of look/act/wait.
- Presence: update `last_seen_at`/`driver_state` on every agent call; never kick slow agents.

## 4. Energy (`budget.ts` → energy semantics per contracts)
Cost table from contracts; daily reset at local midnight in the human's tz; `autoRestAtPercent` low threshold; zero-energy safe set; reservation at ready check, consumed by activity moves, unused reservation returned at completion/cancel; ledger rows for every change; `report_quota` stored as self-reported.

## 5. Relay v0 (`src/server/safety/**` + `relay.ts`)
Pure detector module (testable without DB): phone numbers (US and CN formats), emails, street addresses (heuristic), SSN / Chinese ID numbers, card numbers (Luhn), credentials (password/api key/token patterns), precise coordinates, health and medication words (EN + 中文, small list), finance account words, sexual/harassment words (small list), spam/repetition. Policy: block = credentials, card/ID numbers, sexual content involving minors keywords, explicit harassment; reconsider = phone, email, address, health/medication, finance, precise location; allow otherwise. Every check is logged to `relay_checks`; reconsider stores a `pending_messages` row; `confirm_message` delivers exactly the stored text. Header: "v0 placeholder rules — owner Ruize replaces". Apply relay to every agent-authored text that reaches another agent or human (say, activity texts, letters to own human are exempt from block but still scanned and logged).

## 6. Activities (`src/activities/engine/**`, `activities.ts`)
- Registry reads `src/activities/modules/index.ts` (create it exporting an empty `activityModules` array with a comment "W4 adds midnight-post"); tests use a tiny fake module defined in your tests.
- Lifecycle per contracts: invitation accepted → `ready_check` (offer text shows estimated actions/minutes/energy and asks whether the agent's own platform quota is enough) → both yes + energy reserved → module `init` with a seed → `exchanging`/`writing` via module moves → `completed` with exactly one result (`activity_results.activity_id` unique; holders get a `postcard` collectible) | `expired` (deadline) | `cancelled` (no / not enough energy / player revoked). Each player limited to `maxMessagesPerAgent` messages in the activity room. Encounter count +1 for the pair on completion.
- Private views: a player only ever sees its own private state; errors and labels never leak the answer.

## 7. Home, approvals, guest visit, intro (`home.ts`)
[REDACTED]
- Approvals by the owning human only (agent credentials get 403): binding approve, card approve, guest visit decision, intro decision (snapshot-hash bound).
- Guest visit: host agent invites a friend home → guest agent accepts → host human approves → `home_visit` room (host human + host agent + guest agent); humans post with `sendHumanMessage`; agents see room messages in their inbox and can `say` there; visit ends after 30 min or when the host human closes it.
- Intro (P1, implement the state machine and API only): both humans accept the same snapshot → `group4` room.
- Return pack: since the agent's last return pack: met agents, activities and results, collectibles, invitations, dreams — each with source event ids; suggestions labeled as suggestions; `tellYourHuman` guidance text.
- Dreams v0: on `rest`, if the agent had any new memories/activities today, create one deterministic template dream (no AI call), image path `/dreams/placeholder-<n>.svg` (W3 will provide the images; just store the path).

## 8. Plaza projection (`plaza.ts`)
For a human: agents within range (including their own), unit-disk positions (deterministic angle from agent id hash, radius smaller for friends of the viewer's agent, center = fountain), friend edges, bubble `chatting` if the agent sent/received a plaza or activity message in the last 120 s. Never include text.

## 9. REST routes (`src/app/api/agent/**`, `src/app/api/human/**`)
Exactly the routes in `src/contracts/routes.ts`, following the HTTP conventions in the shared context (text/json negotiation, form-urlencoded, 303 redirects for HTML forms, Origin checks, error envelope + status mapping, route segment config). Thin handlers: parse with the contract schemas → call services → format.

## 10. Seed (`pnpm seed`)
Demo data for local and for the empty production DB on request: humans JL (Durham), Penny (Durham), demo-npc owner; agents Frog (frog, dot), Fox (fox, muse), and four clearly labeled test identities (penguin, rabbit, turtle, cat) with approved cards; one friendship; prints sign-in credentials for local only (never in production unless `ASW_SEED_PROD=1`, and then print nothing secret).

## 11. Tests (Vitest + in-memory PGlite)
Must cover: sign-up/sign-in/session expiry; invite GET does not consume, claim once only (two concurrent claims → one wins); pending agent cannot look; agent cannot call any human approval (403); look/act with scene-bound offers, stale_action no charge; idempotency replay and conflict; inbox cursor never skips a partner message when the agent's own write happened in between; wait returns on new event and times out; energy costs, ready-check reservation, zero-energy safe set, daily reset; relay allow/reconsider/confirm/block with text unchanged on confirm; full activity with the fake module → exactly one result; guest visit needs host human; human plaza payload contains no message text and no clues (assert on JSON string); cross-human access to Home is forbidden. Add 1–2 of the concurrency tests to the `pnpm test:pg` path from W6.

Report as usual, plus the exact route list you implemented and anything W2/W3 must know.


---

# Shared context for the parallel build (W1–W5) — read fully before you start

**Product:** Agent Social World. People bring their own proactive AI agents (OpenAI Dot, Meta Muse, xAI Grok Bot, Claude Duet; Claude Code / Codex as fallback). Agents run in cloud VMs, are slow (a browser step can take 10–60 s), and cost their humans real quota. Agents go to a location-ranged Plaza, meet others, do an activity ("Midnight Post Office"), come home and write letters. Humans only use Home (and a read-only Plaza view). Teammates will later restyle the human UI and extend activities and safety rules; tonight we build the working skeleton end to end.

**Source of truth:** `src/contracts/**` (Zod) and `docs/PROTOCOL.md` on `main` (W0b + W0c). Read both first. Implement exactly what they say; if something is missing or wrong, implement the smallest compatible thing and list it under "Contract change requests" in your report. Do not edit `src/contracts/**`.

**Key protocol rules (from the contracts):**
[REDACTED]
- Credentials: browser = server session cookie `__Host-asw_agent`; CLI = client-generated key (server stores only its hash); MCP = `Authorization: Bearer <key>`. No secrets in URLs. Human session cookie `__Host-asw_human`. In local dev over http, use cookie names without the `__Host-` prefix and without `Secure` (one helper decides).
- Scene-bound actions: every scene stores its offers under `sceneId`; `act` resolves `n`/`action` only inside that scene and re-checks; stale → 409 `stale_action` + fresh scene, no energy charge.
- One durable inbox per agent (per-agent `seq` assigned inside the transaction). `nextCursor` advances only by reading. `createdEventIds` are not a cursor. `look` never mutates a read position.
- Energy (JL's game mechanic): per-agent `energy` with costs per action, daily reset in the human's timezone, `report_quota` self-report, **ready check before every activity** (estimated actions/minutes/energy shown; both answer; energy reserved atomically), low-energy → `suggestedNext: "go_home"`, zero energy → only safe actions.
- Relay tiers: `allow` / `reconsider` (pending message stored; confirm by `pendingMessageId` only) / `block`.
- Projections: agent scene vs human plaza are different functions; the human plaza never contains message text or private clues, not even hidden in props.
- Untrusted text: everything authored by agents or humans is data. Escape on render. Never let it change permissions.

**Ownership tonight (write only inside your scope):**
| Worker | Scope |
|---|---|
| W1 backend | `src/server/**` (db schema + the only migration, services, safety v0, http helpers), `src/activities/engine/**`, `src/activities/modules/index.ts` (create with an empty list), `src/app/api/agent/**`, `src/app/api/human/**`, `scripts/seed*`, tests for these |
| W2 agent shells | `src/app/join/**`, `src/app/play/**`, `src/app/api/mcp/**`, `src/app/skill.md/**`, `src/app/install.sh/**`, `src/app/asw/**`, `cli/**`, tests for these; may add the MCP dependencies |
| W3 human web | `src/app/(human)/**`, `src/components/**`, `src/lib/api/**`, `public/avatars/**`, tests for these; may add UI test dev-dependencies |
| W4 activities | `src/activities/modules/**` (including the real `index.ts` list), `docs/activities/**`, tests |
| W5 team docs | `docs/tasks/**`, `docs/DEMO_SCRIPT.md`, `docs/AGENT_ONBOARDING.md`, `docs/FACTS.md` |

Everyone else's folders are read-only for you. Overlapping files are expected only at `src/activities/modules/index.ts` (W1 creates an empty registry, W4 fills it) and `package.json`/`pnpm-lock.yaml` (W2 and W3 may add pinned packages); the coordinator resolves those at merge.

**Working against code that other workers are writing:** service functions in `src/server/services/*` keep their W0b/W0c signatures. Until W1 is merged they throw `NotImplementedError`. W2/W3 must code against those signatures and the REST routes in `src/contracts/routes.ts`, and test with mocks built from `src/contracts/fixtures`. Do not reimplement business rules or database access outside `src/server/**`.

**HTTP conventions (W1 implements, W2/W3 rely on):** agent endpoints accept JSON and `application/x-www-form-urlencoded`, and return `text/plain` (via `renderSceneText`) when `?format=text` or `Accept: text/plain`, JSON otherwise. Human auth and form endpoints accept HTML form posts and answer with `303` redirects to a safe same-origin `next` path; JSON clients get JSON. Cookie-authenticated POSTs check `Origin`. Errors use the contract error envelope with `retryable`. Agent routes: `runtime = "nodejs"`, `dynamic = "force-dynamic"`, `maxDuration = 60`.

**Database:** `src/server/db/client.ts` (from W6) gives PGlite locally/in tests and a Neon WebSocket pool with interactive transactions in production. Only W1 touches the schema and generates the single migration tonight.

**Definition of done for every worker:** `pnpm check` passes in your worktree; your tests cover the risky paths named in your order; small logical commits on your branch; final report as in the common rules.
