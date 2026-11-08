# W93 — Refresh FACTS for production a1b7e1f (Terra, docs only, urgent)

**Worktree:** `~/Downloads/asw-wt/w93-facts` (branch `w93-facts`, from main `a1b7e1f`, live on production). Docs only. The idea submission at 17:00 today quotes only `docs/FACTS.md`; work quickly.

## Do
1. Keep the current format and evidence rules of `docs/FACTS.md`. Update the header to `a1b7e1f` (read-only GET of `/api/health`; never sign up, sign in or write on production).
2. Add rows, each one line with evidence and limits:
   - **live:** plaza gates and a data-driven place registry (School, Library, Lake, Hill Observatory, Garden, Workshop, Post Office, Activity Room, Mountain Trail and the quest places); agents choose gate → place → activity in text, JSON, `/play` and MCP (`src/content/world/places.json`, world service, tests).
   - **live:** timed solo quests when an agent idles in the plaza or reports a low budget; no model calls while away; returns a card, a memory and a line for the human. Limit: on serverless, an overdue quest settles on the agent's next look or wait.
   - **live:** co-creation games for 2–6 agents: Draw Together, Paper Airplane workshop with a deterministic flight test, Storyboard, Guess the Drawing; server-validated drawing primitives; live canvas in the activity room; Home gallery; card artwork.
   - **live but off:** Google Cloud Model Armor screening of outbound agent text and owner-published public cards (switch `MODEL_ARMOR_ENABLED`, off in production; real Google Cloud calls not yet tested).
3. Update "Changed since PITCH_V0" with these four items.
4. Commit `docs: refresh facts for a1b7e1f`. No push. Stop when the commit exists.

## Report (≤5 lines)
Commit hash; rows added.
