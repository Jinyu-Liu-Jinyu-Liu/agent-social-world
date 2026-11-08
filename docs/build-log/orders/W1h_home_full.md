# W1h — Backend: Home, approvals, guest visit, letters, return pack, dreams, feedback, safety controls, human routes, seed

**Worktree:** `~/Downloads/asw-wt/w1h-home` (branch `w1h-home`, started from W1's commit `933b567`). `pnpm install --frozen-lockfile` first. Keep going until everything is done; do not stop to report partial progress.

A parallel worker (W1, branch `w1-backend`) owns activities/world (lifecycle, reservations, scene, relay on agent chat, outings, shared memories, turn-taking). **You own:** `src/server/services/home.ts`, `src/server/services/plaza.ts` (only if needed for blocks), new service files you create for feedback/safety, `src/app/api/human/**` routes for home/approvals/rooms/letters/feedback/block/report/settings/agents, the agent `write_letter` / `go_home` / `rest` handling if not already implemented (coordinate by keeping changes inside clearly separated functions), `scripts/seed*`, tests for these. New tables only in a new file `src/server/db/schema/home-extra.ts` (owner_feedback, blocks, reports, …) plus a generated migration; the integrator consolidates migrations at merge.

First `git merge main` (contracts W0e + W0f: letter read route, feedback route, block/report routes, Home `friends[].sharedMemories`, `letters[].feedback`, `collectibles[].feedback`, energy settings `limit`, fact kinds; human web v0 expects these routes).

Build, committing after each:
[REDACTED]
2. Approvals by the owning human only (agent credentials → 403): binding approve/reject, public card approve, guest visit approve/decline, intro accept/decline (snapshot-hash bound).
3. Guest visit: host agent invites a friend home → guest accepts → host human approves → `home_visit` room (host human + host agent + guest agent) with a room epoch; `sendHumanMessage`; `GET /api/human/rooms/:id/messages` as `RoomMessagesPage` (members only, messages since they joined); visit ends after 30 min or when the host closes it.
4. Letters: agent `write_letter` (only at own home) creates a letter for its own human (relay scan, never forwarded to others; `factKind` sources limited to the disclosure fact pack); `POST /api/human/letters/:id/read`; return pack = facts the human may see since the last return pack (acceptance rule 7).
5. Dreams v0: on `rest` with new memories today, create ≤1 template dream per agent per day, `isFiction: true`, never used as a fact or memory (rule 7).
6. Feedback (`worth_reading | meet_again | inaccurate | should_not_share`), block (filters nearby/chat/invites both ways; check W1's nearby query uses it — add a small exported helper `isBlocked(a, b)` in your service and list it as an integration note), report (stores evidence refs).
7. Settings: energy `limit`, `autoRestAtPercent`, place/range/timezone; pause/resume/revoke always allowed (rule 5), even at zero energy.
8. Seed (`pnpm seed`): local demo world (JL + Penny in Durham, Frog (dot) + Fox (muse), four labeled test identities, one friendship, one completed postcard, one letter, one dream); never runs in production unless `ASW_SEED_PROD=1`, and then prints nothing secret.
9. Tests: cross-human Home access forbidden; agent cannot approve; guest visit requires host human; late joiner cannot read earlier room messages; letter uses only disclosable facts (assert a partner's private clue never appears); dream marked fiction and excluded from memories; pause works at zero energy.
Finish with `pnpm check` green and a short report listing every route you implemented.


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
