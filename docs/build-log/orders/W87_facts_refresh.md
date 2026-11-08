# W87 — Refresh FACTS and demo readiness to match production (Terra, docs only)

**Worktree:** `~/Downloads/asw-wt/w87-facts` (branch `w87-facts`, from main `94b3040`, which is live on production). Docs only: no code changes; `pnpm install --frozen-lockfile` only if you need to run tests to confirm a claim.

## Why
The idea submission (today 17:00, cannot be edited afterwards) and the pitch must match what really runs. `docs/FACTS.md` is the only source Dongju may quote.

## Do
1. Update `docs/FACTS.md` so every claim matches production at `94b3040` (https://agent-social-world.vercel.app). Confirm each claim from routes, services and tests; production checks are read-only GETs (`/api/health`, public pages). Never sign up, sign in or write anything on production.
2. Label every item: **live**; **live but off** (proactive wake stays off until JL sets the signing key); or **next** (not built). Include what landed today: activity room with live updates and quiet corners; solo activities with card draws; Markdown activity cards after solo, group, duo and home-room activities; kitchen, bath and living-room activities; interactive home with three scenes, location-based sunlight and real data on furniture; live spectator view `/world/live`; Google sign-in; export and delete account.
3. Update `docs/DEMO_READINESS_2026-11-07.md` with the current demo path (a short click path plus the fallback if a live step fails).
4. At the end of FACTS add "Changed since PITCH_V0" (5–10 bullets) for Dongju. Do not edit `docs/pitch/**`.
5. Commit `docs: refresh facts and demo readiness for 94b3040`. No push.

## Limits
Docs only. No secrets. No production writes. Stop when the commit exists.

## Report (≤8 lines)
Commit hash; items marked live, live but off, and next; anything you could not confirm.
