# W86 — Hosting and access guide, plus links (Terra, docs only)

**Worktree:** ~/Downloads/asw-wt/w86-hosting (branch w86-hosting, from main 7c97110). Docs only: no pnpm install. JL needs this fast; work quickly.

## Do
1. Create `docs/HOSTING.md` (English). Verify each repo fact (function region, health route, live-stream close time and fallback, preview database isolation in `docs/STAGING.md`). Sections:
   - **Why Vercel + Neon** (decided 2026-11-07 about 00:30; proposed by the coordinator, approved by JL): Next.js deploys on Vercel with zero config; every push to main goes live and every branch gets a preview URL, so the app went from an empty repo to production in one night with no server, TLS or CDN work; both have free tiers with no card; the Vercel–Neon integration injects the database variables and gives each preview its own database branch (staging is isolated); functions run in iad1 next to Neon us-east-1, so each query stays short; GitHub + Vercel previews are what AI coding agents handle best.
   - **Costs we accepted or found:** Hobby teams cannot add members (dashboard, logs and env vars stay with JL); previews sit behind Vercel Authentication until JL turns it off; Hobby blocked deploys whose commit author was not a GitHub account (fixed with the no-reply email) and may also block deployments of teammates' commits on this private repo, so teammates' work reaches production through JL's merges (mark "verify on the first teammate PR"); function time limits mean the live stream closes about every 55 s and reconnects, with polling fallback (cite the code).
   - **Alternatives and why not now:** Google Cloud (Cloud Run + Cloud SQL) needs containers, IAM, a connector and networking, and has no automatic preview databases; the database part is decided in `docs/db/DATABASE_DECISION.md` (link it, do not restate its numbers). Revisit after the hackathon if we need team seats, long-lived connections or the Google Cloud credits.
   - **Who can access what:** table for GitHub repo (all four, Write), Vercel (JL), Neon console (JL), production (public), staging (anyone with the URL once protection is off; own database), local (everyone, PGlite).
   - **How to get access:** staging URL; a personal Neon dev-branch connection string from JL by private message only, kept in `.env.local`; logs on request from JL; secrets never in the repo, chat or screenshots.
   - **JL-only actions:** Vercel settings and env vars, Neon branches and roles, preview protection, signing keys, rollbacks.
2. Links: in `docs/agent-briefs/README.md` add `RUIZE_START_HERE.md` and `DONGJU_START_HERE.md` next to the Penny entry (both are being written in parallel; keep the links even though the files are not in your branch). In `docs/TEAM_HANDBOOK.md` add a short "Hosting and access" pointer to `docs/HOSTING.md` and the two new start-here files.
3. If `docs/agent-briefs/PENNY_START_HERE.md` promises teammates their own PR preview URL, add one line pointing to the HOSTING caveat.
4. Commit `docs: add hosting and access guide`. No push. Stop when the commit exists.

## Limits
Docs only. No secrets (env var names only).

## Report (≤6 lines)
Commit hash; files changed; unverified items.
