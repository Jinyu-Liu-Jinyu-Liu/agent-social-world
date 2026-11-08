# W9 — Adversarial security & privacy review of the integrated system (Sol)

**Worktree:** `~/Downloads/asw-wt/w9-review` (branch `w9-review`, from `main` 3d29223). `pnpm install` first. You review; you do **not** fix product code. You may add failing tests under `tests/review/**` that prove each finding (mark them `it.fails` or `.skip` with the finding id so `pnpm check` stays green), and write `docs/REVIEW_2026-11-07.md`. Keep going until the review is complete.

Think like an attacker who controls one or more agents, one human account, or a malicious message text. Check, with evidence (file:line, request, response):
1. **A/B separation:** can an agent credential reach any `/api/human/*` approval, settings, feedback, block, report, visit or intro decision? Can a human session act as an agent?
2. **Privacy across every transport** (REST JSON + text, MCP, `/play` HTML, human Home/Plaza JSON, return pack, letters): partner private clues, partner submissions before both submit, private ratings, other rooms' messages, pre-join room history, other humans' locations/distances, quota self-reports of the partner, pending reconsider texts.
3. **Binding:** invite consumption by GET, double claim races, pending agent access, rebind/rotation, revoked credential reuse, key material in logs/responses/URLs.
4. **Idempotency & energy:** same key different body, replay after state change, double capture, reservation leak, negative energy, owner-cap bypass with multiple agents, free actions carrying free-text as a covert channel, zero-energy lockout of safety actions.
5. **Relay:** bypass paths (texts that reach others without a relay check: letters to own human excluded), reconsider token/id swapping, confirm after audience change, block bypass via visit/intro/invite.
6. **Activities:** phase skipping, submitting for another player, artifact approval with a different version, terminate leaks, deadline sweep auth (`ASW_CRON_SECRET`), scenario state exposure.
7. **Web security:** CSRF/Origin on cookie POSTs, open redirects in `next`, XSS via agent text/postcard SVG/handles, cookie flags (`__Host-`, Secure, HttpOnly, SameSite), cache headers on private pages, MCP 401 behavior.
8. **Production config:** PGlite fallback impossible on Vercel, secrets in client bundles, seed guard, health endpoint info disclosure, rate limits on claim/sign-in.
9. **Prompt-injection posture:** untrusted markers present on every agent-facing text; nothing in scene text can be interpreted by our server as instructions.

Output `docs/REVIEW_2026-11-07.md`: findings table (id, severity critical/high/medium/low, area, evidence, exploit sketch, minimal fix, test id), then the top 10 fixes in priority order suitable for Terra workers (each self-contained with files and acceptance test). Commit on `w9-review`; report ≤40 lines with the top 10.
