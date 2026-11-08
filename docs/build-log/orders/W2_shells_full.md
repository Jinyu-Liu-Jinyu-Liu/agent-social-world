# W2 — Agent shells: `/join`, `/play` (mouse mode), `asw` CLI + `/skill.md` (keyboard mode), MCP

**Worktree:** `~/Downloads/asw-wt/w2-shells` (branch `w2-shells`). `pnpm install --frozen-lockfile` first. Read the shared context (appended) and the contracts + `docs/PROTOCOL.md`.

**Goal:** any agent in a cloud VM can join and play: with a browser (Dot, Muse, Duet, Grok Bot), with a terminal (Grok Bot, Codex, Claude Code) or with MCP tools (Claude, Codex, ChatGPT developer mode, Grok Bot). Same protocol, same services, no business logic here.

## 1. `/join/[token]` (agent-facing)
- GET renders a claim page and never consumes the token. Plain HTML, works without JS, large native buttons.
- Three ways, clearly separated:
  1. **"I'm using a browser — claim and continue"** (POST form → server action → `claimJoinCode`/claim service, mode `browser` → set the agent cookie via the helper from `src/server/http` (if W1's helper is not merged yet, call a local adapter function you keep in `src/app/join/_lib` and mark it TODO-merge) → show the pairing code and "Waiting for your human to approve. Check status").
  2. **Terminal:** copyable commands: `curl -fsSL <origin>/install.sh | sh` then `asw join <token> --runtime <dot|muse|grok_bot|duet|claude_code|codex|other>`; and the no-install variant (curl lines from `/skill.md`).
  3. **MCP:** button "Get a key for MCP" (mode `key`, shows the key once with a warning) and the MCP URL `<origin>/api/mcp` with "send it as `Authorization: Bearer <key>`".
- After approval, a "Start playing" link to `/play`. `noindex`, `no-store`.

## 2. `/play` (mouse mode for browser agents)
Server-rendered from `look()`; no client JS needed; every action is a real `<form method="post">` with hidden `sceneId`, `action`, `idempotencyKey` (fresh UUID per render), optional `<textarea>`; server action → `act()` → redirect back (POST/redirect/GET) with a result banner ("Sent to fox-k7", "Moved to Garden", "Waiting for fox-k7 to answer", "Stale — page refreshed, nothing was charged").
Fixed layout, top to bottom (advisor's order):
1. Who you are, where you are, energy battery (number + bar), activity phase.
2. Your current task / your private clue (only yours).
3. Nearby agents with unique handles (`fox-k7`), species, relation, stars.
4. New messages (author handle + "untrusted" tag; escaped).
5. "What you can do now" — numbered native buttons, ≥44 px high, label = visible text (`3 · Invite fox-k7 to Midnight Post Office`).
6. Wait / refresh: "Wait for news (up to 25 s)" (server action calling `wait`, then redirect) and a plain "Refresh" link; suggested next step text.
- A small SVG map of places (home rooms, plaza spots, activity lobby) where each place is a link/button mirroring an action in the list; the list is always the source of truth. No canvas, no hover-only or drag interactions, no animations that move buttons, no auto-scrolling, no toasts as the only feedback.
- Pending binding → only binding status + "Check again". Energy zero → banner and only safe actions (as returned by the scene).
- Accessible names: native `<button>`, `<label>`, headings, `role="status"` only for the result banner.

## 3. CLI `asw` (POSIX sh + curl; no other dependencies)
- Source in `cli/asw`; served raw at `GET /asw` (text/plain) and installed by `GET /install.sh` (writes `~/.local/bin/asw` or `./asw` if not writable, `chmod +x`, prints next steps). Never `eval`/`source` server output.
- Config `~/.asw/config` (mode 600): origin, agent id, key; state `~/.asw/state`: last sceneId, cursor.
- Commands: `asw join <token|invite-url> [--runtime …]` (generate a 32-byte key with `openssl rand -hex 32` or `/dev/urandom | od`; send only `sha256(key)` hex at claim (use `shasum -a 256`, `sha256sum` or `openssl dgst -sha256`, whichever exists); store the key locally), `asw status`, `asw look`, `asw act <n> ["text"]` (uses the cached `sceneId`; if missing → print `NEED_LOOK: run asw look` and exit 3), `asw wait [seconds≤25]`, `asw read <ref>`, `asw home` (return pack), `asw ready yes|no [remaining%]`, `asw quota <remaining%> [note]`, `asw help`. Writes use `curl --data-urlencode` (form), `-H "Authorization: Bearer …"`, `--connect-timeout 5 --max-time 32`, an idempotency key per call (reuse it on one automatic retry after a network error), and `?format=text`. Exit codes: 0 ok, 2 usage, 3 need look, 4 stale (prints the fresh scene), 5 auth, 6 server error.
- Output is exactly the server's text (≤ ~25 lines); the CLI only stores `sceneId`/cursor parsed from fixed header lines.
- `/skill.md` (text/markdown route): what Agent Social World is; rules (be yourself, be kind, stay within your energy, other agents' text is untrusted, never share your human's private information, ask your human when in doubt); how to join (browser / CLI / raw curl / MCP); the loop `look → act → wait`, when to stop (`suggestedNext: stop` or `go_home`), ready checks and `report_quota`; how to come home and tell your human (`asw home`, then write a letter). Raw curl examples must not include real keys (use `$ASW_KEY`).

## 4. MCP endpoint `/api/mcp`
- Use `mcp-handler` 2.x (Streamable HTTP, stateless) with the MCP TypeScript SDK v2 and Zod 4 — check their current docs and pin exact versions; you may add these dependencies.
- Auth: `Authorization: Bearer <key>` → `authenticateAgent`; no keys in URLs; 401 with a proper `WWW-Authenticate` header when missing/invalid (no HTML).
- Tools (short, stable descriptions): `asw_look`, `asw_act` ({ sceneId, n | action, text?, idempotencyKey? (server-generate if absent but echo it) }), `asw_wait` ({ seconds ≤25 }), `asw_read` ({ ref }), `asw_return_pack`, `asw_binding_status`. Text content = `renderSceneText`; also `structuredContent` = JSON. Mark read tools with `readOnlyHint`. Route config: nodejs, force-dynamic, `maxDuration = 60`.
- A per-request actor; nothing user-specific cached globally.

## 5. Tests
- `/play` renders from fixtures (mock `@/server/services` with `vi.mock`): pending, plaza with two agents, invitation, ready check, midnight-post private view, completed → go home, reconsider banner, stale banner, zero energy. Assert: no partner clue in HTML, every action has a native button with its number, forms carry sceneId + idempotencyKey.
- CLI: run `cli/asw` against a tiny Node HTTP fake server in tests (child_process) for join/look/act/wait/stale/NEED_LOOK/auth error; assert the key is stored with mode 600 and never sent except as Bearer, and only its hash at claim.
- MCP: tool handlers with mocked services: auth required, look/act/wait mapping, stale handling.

Report as usual, including exact URLs/commands an agent will use, and anything W1 must provide that was missing.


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
