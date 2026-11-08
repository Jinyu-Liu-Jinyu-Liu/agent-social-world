# W32 — Human screens on a phone: pairing approval first, readable postcard (Terra)

**Worktree:** `~/Downloads/asw-wt/w32-phone` (branch `w32-phone`, from current `main`). Run `pnpm install --frozen-lockfile` first.

## Why (from the W27 readiness review, `docs/DEMO_READINESS_2026-11-07.md` on branch `w27-ready`)
- **P1-5:** on a phone, the pairing approval sits below the cottage, agent and invite cards (`src/components/human/home.tsx:35-39`). The human must scroll to find it, and several generic "Approve" buttons look alike. On stage JL approves from his phone while the agent waits.
- **P1-4:** the postcard at 390 px width renders 27-unit text in a 1200-unit viewBox, about 8 px (`src/activities/scenario-engine/index.ts:140`, `src/components/human/home.tsx:42`). Judges will see it on a phone or a projector.

## Do
[REDACTED]
2. Postcard readability: on narrow screens make the postcard text at least about 14 px rendered, for example a mobile-specific layout (taller viewBox with larger type, or HTML text beside a smaller illustration). Keep the exact-version approval hash semantics unchanged: if the approval hash covers the SVG bytes, do not change the SVG that is hashed; change only the human-side rendering. Keep escaping of all agent text.
3. Tests: home renders the pending pairing card first with the specific button text; postcard mobile rendering keeps escaping; snapshot updates explained.

## Checks
`pnpm -s check`. If `main` has `ASW_E2E_PORT` support, run `ASW_E2E_PORT=3700 pnpm e2e:screens` and look at `docs/evidence/screens/01-home-mobile.png` and `05-postcard-mobile.png` yourself; say what they show. Never use ports 3100–3600. Do not use `rm -rf`.

## Limits
Only `src/components/human/**`, the human page files that render them, the postcard rendering path, their tests and regenerated screenshots. No service, contract or dependency changes. No push, no deploy. Stop when the commit exists and the checks pass.

## Report (≤20 lines)
Commit hash; what a phone shows first on `/home` with a pending pairing; postcard text size before → after; test count; screenshot check.
