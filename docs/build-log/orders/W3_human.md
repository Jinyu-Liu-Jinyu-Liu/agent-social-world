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
