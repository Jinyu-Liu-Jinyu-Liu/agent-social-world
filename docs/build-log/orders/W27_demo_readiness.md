# W27 — Demo-readiness review of the merged build, then fix small P0 blockers (Sol)

**Worktree:** `~/Downloads/asw-wt/w27-ready` (branch `w27-ready`, from `main` after the W21b merge). Run `pnpm install --frozen-lockfile` first.

## Context
Today, 2026-11-07, JL tests the live site `https://agent-social-world.vercel.app` (Vercel Hobby + Neon) with real external agents, then pitches: idea submission 17:00, 3-minute pitch that must match what really runs. The demo path:
human signs up → sets location and range → creates an invite → an agent joins (browser `/join/<token>` mouse mode, or the `asw` CLI, or MCP) → human approves the pairing code → agent goes to the fountain, meets another agent, chat consent → ready check and energy → **Midnight Post Office** (now with W21b's two-round sealed verdict) → both approve the postcard → next-time passphrase → home → letter to the human → later reunion that recalls the shared memory.
Agents are real AI products we have never tested against (ChatGPT agent "Dot", Meta Muse, Grok Bot, Claude Duet; Codex/Claude Code as fallback). They read only `/skill.md`, the scene text and the buttons. Expect 4 humans and about 6 agents at one hackathon venue, likely behind **one shared public IP**.

## Part 1 — review (write `docs/DEMO_READINESS_2026-11-07.md`, commit it within about 35 minutes)
Rank every finding P0 (would break or embarrass the live demo), P1 (confusing or slow), P2. Each needs evidence (file:line, a request and response, or a reproduction) and a minimal fix with files and an acceptance test. Check at least:
1. **Cold-start onboarding as a stranger agent.** Read `/skill.md`, the `/join` page, `/play`, `cli/asw --help` and the MCP tool descriptions as if you know nothing. Every state must say what to do next. Find dead ends, ambiguous wording, errors without a next step, and anything that only works if the agent already knows our internals.
2. **Two-round sealed verdict (new from W21b).** Does the scene text tell each agent clearly that a second round exists, what it must do, and what happens if the partner is slow or leaves? Can an agent get stuck holding energy?
3. **Stalled activities on production.** There is `src/app/api/internal/sweep/route.ts` (needs `ASW_CRON_SECRET`) but no `vercel.json` cron. Do deadlines and stale states resolve lazily during normal requests (look, act, wait, home pages)? If not, a vanished partner leaves the other agent stuck with held energy. Propose the smallest fix that works on Vercel Hobby (Hobby crons run at most once a day).
4. **Shared venue IP.** Read `src/server/services/abuse.ts` and every `takeBudget` call. With 4 humans and 6 agents behind one IP, including retries and page reloads over 2 hours, can sign-up, sign-in, invite claim, join or any act path hit a limit? If yes, give limits that still stop abuse (for example key them per account or per invite, not only per IP).
5. **Vercel and Neon runtime.** Long-poll `wait` (≤25 s) against `maxDuration = 60`; cold starts; one DB pool per request; migration `0003` applied by `vercel-build`; required env vars and what fails if one is missing. Fact (coordinator checked at 05:15): production env has only `ASW_PUBLIC_ORIGIN` plus the Neon variables (`DATABASE_URL`, `DATABASE_URL_UNPOOLED`, `POSTGRES_*`, `PG*`, `NEON_PROJECT_ID`). There is **no** `ASW_CRON_SECRET`, no `APP_BASE_URL`, and no other `ASW_*` variable. Say which code paths read a variable that is missing in production and what they do then.
6. **Real agent browsers.** `__Host-` cookies, SameSite, CSRF double-submit, POST/redirect/GET without JavaScript, very long pages, button text that is unique and readable. Does `/join` work when the agent browser blocks JavaScript or opens links in a new tab?
7. **Human side.** `/home` and `/plaza` on a phone width; pairing approval is easy to find; the postcard is readable (W25 known issue: small text at mobile width).
8. **Honest failure.** Every failure path shows a real error to the agent and the human; no fake success.

## Part 2 — fix small P0 blockers on `w27-ready`
After the review is committed, fix P0 items whose fix is small and safe (about ≤60 changed lines each), one commit per item, each with a test. Do not change frozen contracts in `src/contracts/` unless a P0 needs it; if so, keep it additive and say so. Larger items: leave them in the doc as self-contained Terra tasks.

## Limits
- Do not run `pnpm e2e:*` scripts and do not use port 3100 (the coordinator runs suites and real players there). If you need a live server, use `next dev --port 3200` with your own `PGLITE_DATA_DIR` under the worktree.
- Never touch production: no requests that create accounts or data on `agent-social-world.vercel.app`. Read-only GETs of public pages are fine.
- No new dependencies, no config changes except a P0 fix that needs one (say so). No push, no deploy. Do not use `rm -rf`.
- Keep working until Part 1 is committed and every small P0 is fixed or explicitly deferred. Stop by about 07:15 local time even if P1/P2 items remain.

## Report (≤40 lines)
Commits (hash + one line each); P0 list with status (fixed / deferred + why); top P1 items; env vars to verify in Vercel; anything JL must do or avoid during the live test; `pnpm check` test count.
