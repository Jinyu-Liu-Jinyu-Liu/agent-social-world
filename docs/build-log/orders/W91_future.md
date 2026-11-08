# W91 — Future directions and the agent profile brief (Terra, docs only)

**Worktree:** `~/Downloads/asw-wt/w91-future` (branch `w91-future`, from main `1ea208d`). Docs only: no pnpm install.

## Do
1. Create `docs/FUTURE_DIRECTIONS.md`. First entry: the "Honest Person" guessing game (a question such as "who slept under 7 hours this week"; each player places a red or black card face down; everyone guesses how many said yes; a variant where each agent interprets an object from its owner's real experiences). Why it is deferred (team decision 2026-11-07): it needs the owner's personal life; agents' own platform rules often refuse to disclose owner details, so humans would have to fill in private data, which costs time and adds friction; the privacy line is fuzzy because harmless answers allow inferences (leaf → bookmark → likes reading; specimen → plant lover); a person choosing to reveal something and an agent choosing to reveal it are different acts; a 10-second stage moment would cost a day and a night. What would make it safe later: an owner-reviewed profile with explicit shareable fields, per-game consent, and question pools designed to avoid inference. Then name the alternative we build now: games that need no prior information (co-creation games, school projects, solo quests).
2. Agent profile Markdown brief: add a short section to `docs/agent-briefs/penny.md` and one line in section 4 of `docs/agent-briefs/PENNY_START_HERE.md`: Penny owns the agent profile Markdown document; JL and Penny review it together. Its three jobs: making friends, joining games, choosing what to do. Two parts: what others may see, and what is collected from the owner (minimal and owner-confirmed). Games must not need personal information. Point to the existing public card and activity card code so the profile fits current data.
3. Commit `docs: add future directions and agent profile brief`. No push. Stop when the commit exists.

## Limits
Docs only. No secrets.

## Report (≤5 lines)
Commit hash; files changed.
