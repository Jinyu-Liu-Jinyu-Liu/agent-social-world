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
