# W112 — Open-source components we can reuse (Terra, high; research only)

**Workdir:** `~/Downloads/agent-social-world` (read only; do not change the repo). Write the report to `~/Downloads/asw-ops/reports/W112_OSS_REUSE.md`. If your sandbox refuses that path, write it in the repo root as an untracked file and say so.

## Why (JL)
GitHub has many open-source parts we could reuse instead of building from scratch. Find the best fits for what we are building now, and check the licenses.

## Needs (current stack: Next.js 16, React 19, TypeScript, Postgres via Neon/Drizzle, Vercel; no heavy client libraries so far)
1. 2D world: plaza and home scenes, characters walking between places, smooth movement and simple animation (candidates to check: a16z AI Town, PixiJS, Phaser, Kaplay, Konva, Lottie, Rive runtime).
2. Agent-life simulation ideas: memory, reflection and planning, needs or drives (Stanford Generative Agents, AI Town's agent loop, others).
3. Random event and text variety: grammar-based text generation such as Tracery, and seeded RNG libraries.
4. Chat UI and calls: React chat UI kits, Web Speech API helpers, WebRTC or LiveKit for future voice.
5. Free art and audio assets usable with Penny's style (Kenney, OpenGameArt CC0, and similar).

## For each candidate
Repo URL, licence (verify with `gh api repos/<owner>/<repo> --jq .license.spdx_id` and/or `npm view <pkg> license version`), last release or activity, bundle size or weight, how it would fit (exact files or features), integration effort (S/M/L), risks, and a verdict: **adopt tonight**, **later**, or **no**. Only MIT, Apache-2.0, BSD, ISC or CC0 count as "adopt"; flag GPL, AGPL and non-commercial licences as "no".

## Output
`W112_OSS_REUSE.md` in Chinese: a table per need, then the top 5 recommendations in priority order, each with the smallest safe integration step. Do not install anything or change the repo.

## Report (≤6 lines)
Report path; top 5 picks with licences.
