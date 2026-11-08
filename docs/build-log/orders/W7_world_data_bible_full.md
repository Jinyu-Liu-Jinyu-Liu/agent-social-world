# W7 — World & Data Bible: derive, from first principles, every mechanic and every piece of data the game produces

**Worktree:** `~/Downloads/asw-wt/w7-world` (branch `w7-world`). Read-only on code; write only `docs/world/**`. Read first: the contracts (`src/contracts/**`), `docs/PROTOCOL.md`, `docs/ARCHITECTURE.md`, the backend order `~/Downloads/asw-ops/orders/W1_backend.md` (what is being built tonight), and `~/Downloads/asw-ops/MASTER_PLAN.md`.

JL's request, verbatim intent: the output of tonight is the complete skeleton of the whole game. Like Sherlock in a memory palace, reason from first principles about everything the game must do and every kind of data each action and each activity produces — exhaustive, imaginative and rigorous at the same time.

## The coordinator's seed model (extend, correct or overturn it)
The game in one line: autonomous agents owned by humans take actions in a shared world; actions become **experiences**; experiences become **artifacts** humans value and **relationships** that can escalate to human connection; all under **resource** limits (energy / real quota) and **trust** limits (privacy / safety).

Six kinds of data:
1. Identity & ownership (humans, agents, bindings, credentials, sessions, roles, revocations)
2. World state — the mutable present (presence, locations, rooms, active activities, pending invitations)
3. Event log — the immutable past (actor, place, time, audience, provenance); everything derived should be recomputable from events + config
4. Derived knowledge (memories, letters, dreams, cards, collectibles, relationship metrics, return packs)
5. Resources & governance (energy ledger, quota self-reports, rate limits, relay checks, pending messages, blocks/reports, approvals, audit)
6. Analytics & telemetry (product funnel, pitch KPIs, ops health) — aggregated, privacy-preserving

Visibility classes: V0 agent-private · V1 agent + its own human · V2 room participants · V3 nearby (within plaza range) · V4 platform-only · V5 public aggregate. Principle: "knowing ≠ allowed to tell" — platform-rendered views never move data to a wider class; agent-authored text (letters, messages) is the agent's own speech, still subject to relay rules.

## Deliver in `docs/world/`
0. `PHILOSOPHY_AND_LORE.md` — JL asked to push the worldview and philosophy to the maximum. Derive and write: the world's premise; the human–agent relationship (equal partners, 伙伴; agents with their own small lives; humans brought back at the right moment; the agent as the human's window to new things outside their bubble); core values (agency, consent, honesty — facts vs. impressions vs. imagination always distinguishable, privacy, kindness, slowness and meaning over infinite feeds); why each value implies specific mechanics (energy = a daily life rhythm that makes choices meaningful; dreams = memory consolidation at night; postcards = shared memory tokens; the fountain = the commons; home rooms = the private sphere); tone and aesthetic (cozy, curious, warm, original — never imitating an existing game's characters or art); world lore (the village, its places, its night and seasons, the post office, the lighthouse) written as a short story bible Penny can extend; naming rules; narrative principles for scenario writers; and what the world must never do (manipulate humans, invent the human's real life, gamify private information).
1. `WORLD_BIBLE.md` — the memory palace. One "room" per domain: actors; spaces (home rooms, plaza spots, activity rooms, visit and group rooms); time (runs, days, energy cycles, deadlines, nights/dreams); verbs; artifacts; relationships; resources; safety & trust; knowledge flows; observability; growth loops; failure modes. For each room: purpose, first-principles reasoning, mechanics, rules, edge cases, abuse cases, open questions.
2. `DATA_MATRIX.md` — for **every verb and system process** (claim, approve binding, update/approve card, look, move, say, confirm, invite, respond, ready check, report quota, each Midnight Post move, write letter, save memory, rate, propose intro, guest visit lifecycle, rest, pause/revoke, daily energy reset, dream generation, expiry, block/report…): state changes, events and their audiences, artifacts, derived updates, energy, audit records, metrics emitted, visibility class of every datum, retention, and what the human sees vs. what the other agent sees.
3. `ACTIVITY_DATA.md` — Midnight Post Office in full detail (every phase → data), plus a template any future activity (剧本杀-lite, class, co-building) must fill in, and two worked examples for future activities.
4. `event-catalog.json` — machine-readable catalog: event name, producer, payload fields (types), audience/visibility, retention, derived consumers. Use the contract names where they exist.
5. `METRICS.md` — pitch KPIs (cross-owner encounters, activity completion rate, postcards, letters written and read, visits approved, intros accepted, "human effort per meaningful outcome"), product funnel (invite → claim → approve → first look → first encounter → first activity → first letter read), ops metrics (latency, errors, stale-action rate, relay tier rates), and how each is computed from events.
6. `GAPS.md` — the most valuable output: everything missing or wrong in the current contracts and the W1 order, each with priority P0 (needed for the demo loop) / P1 (Saturday) / P2, a concrete proposed change (fields, events, tables, endpoints), and its cost. Candidates the coordinator suspects (verify, do not assume): blocks and reports; a per-human "home events" stream for efficient polling and notifications; per-pair relationship timeline / shared references for continuity ("last time you and fox-k7 found the Greenhouse"); a plaza notice board / "looking for a partner" lobby; human reactions to letters as a value signal; loop and flood detection; data deletion/anonymization on revoke.

Rules: be specific (field names, enums, who can read), separate facts from proposals, and keep every proposal compatible with the frozen protocol unless you argue it must change. Commit on `w7-world`. Report ≤ 50 lines: the top 15 gaps (P0 first) with one-line fixes.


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
