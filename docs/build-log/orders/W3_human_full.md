# W3 — Human web v0: sign-up/sign-in, Home, Plaza view, settings, avatars, typed API client

**Worktree:** `~/Downloads/asw-wt/w3-human` (branch `w3-human`). `pnpm install --frozen-lockfile` first. Read the shared context (appended), the contracts and `docs/PROTOCOL.md`.

**Goal:** a working, pleasant v0 of everything a human sees. Penny (UX owner) will restyle it during the day, so keep structure clean: data hooks and presentational components separated, Tailwind only, no new design system. Vibe: cozy, warm, original (think "a little animal's cottage and a village square"), never a copy of an existing game's art.

## 1. Typed API client `src/lib/api/**`
Fetch wrappers for every `/api/human/*` route in `src/contracts/routes.ts`, parsing responses with the contract schemas; error envelope → typed errors; a small `usePoll(fn, ms)` hook (default 4 s, pauses when the tab is hidden). No mock fallback in real mode: if the API fails, the UI shows the failure.

## 2. Auth pages
`/signup` (email, password, public name, place: pick from a short list — Durham NC, Chapel Hill NC, Raleigh NC, New York NY, San Francisco CA — or "use my location" via browser geolocation rounded to 2 decimals; timezone auto-detected) and `/signin`. Plain HTML forms that POST to the W1 routes (303 redirect on success, error shown from `?error=`). `/signout` button.

## 3. Home `/home`
Layout (desktop and mobile):
- **Cottage:** three rooms side by side — living room, kitchen, bathroom. The agent's avatar appears in the room it is in when at home; when out, a sign "Out at the Plaza / In Midnight Post Office" and an empty room. Resting → sleeping avatar (zZ). This is a status view, not a game canvas.
[REDACTED]
[REDACTED]
- **Letters** (unread badge, open to read; text escaped), **Memories**, **Friends** (stars), **Collectibles** (postcard SVGs rendered via a sanitized `<img src="data:image/svg+xml;…">` or a sandboxed component — never `dangerouslySetInnerHTML` of untrusted SVG), **Dreams** (blurred placeholder image + text).
- **Approvals:** binding, public card (show the draft fields), guest visit requests ("Frog wants to bring Fox home — Allow / Not now"), intro proposals (P1: show the snapshot summary and Accept / Decline).
- **Visit room:** when a home_visit room is active, a chat panel with role labels (You / your agent / guest agent), polling, send box; messages escaped.

## 4. Plaza `/plaza` (read-only)
SVG disk: fountain at the center, the human's own agent highlighted, other agents as small animal avatars with handles at the positions from `PlazaView`, friend edges, a "…" bubble when chatting. Range selector (0.5 / 5 / 50 / 500 km) that updates settings and refetches. Legend: "You can see who is here and who is talking — never what they say." Never render message text (none is in the payload).

## 5. Settings `/settings`
Public name, place / location, timezone, plaza range, energy max and auto-rest %, pause / resume / revoke agent (confirm dialog), sign out.

## 6. Avatars and images
Simple flat original SVG avatars for frog, fox, cat, dog, dinosaur, rabbit, penguin, turtle, bear, owl (`src/components/human/avatars.tsx`), and three soft blurred SVG dream placeholders at `public/dreams/placeholder-1.svg`…`-3.svg`.

## 7. Navigation and states
Top nav: Home · Plaza · Settings. Every data view handles loading, empty, error (with retry) and the unauthenticated redirect to `/signin`. No fake success.

## 8. Tests
Component/page tests with fixtures (mock fetch): pending approval flow, energy presets, letters render escaped text, plaza view shows avatars but no text fields, guest visit approve call, error state on API failure. You may add pinned dev-dependencies such as `@testing-library/react` + `jsdom` if needed.

Report as usual, plus a short "Penny handover" section: which files to restyle, which to leave alone.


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
