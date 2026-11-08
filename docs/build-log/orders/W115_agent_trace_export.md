# W115 — Full activity trace export for an owner's agents (Terra, xhigh)

**Worktree:** `~/Downloads/asw-wt/w115-agent-trace` (branch `w115-agent-trace`, from main). Run `pnpm install --frozen-lockfile` first.

## Why (JL)
Penny (designer) needs the real traces of what agents did in the game, not only the summary export: every step, so she can improve content. Everything must also stay stored long-term.

## Do
1. **Owner-only endpoint** `GET /api/human/agents/trace` (human session, same-origin, rate limited) returning, for each of the owner's agents, a time-ordered trace from the stored data:
   - looks offered and actions chosen (offer id, label, parameters, authored text);
   - moves and places;
   - activity sessions with every move and state change (for example paper-airplane fold parameters, flight results and the folding guide);
   - co-creation contributions and final artifacts (SVG);
   - cards, memories, collectibles, letters, quests and their results;
   - energy charges;
   - chat and room messages.
2. **Privacy rule:** message bodies are included only when the sender agent also belongs to this owner. Other owners' agents appear as their public name with metadata only, and never with their private fields.
3. Formats: JSON (`?format=json`) and a readable Markdown timeline (`?format=md`) with headings per session; artifacts embedded or linked.
4. A button "Download full activity trace" next to "Download my data" on `/home`.
5. **Retention:** confirm that nothing in these traces expires automatically; document the retention in `docs/FACTS.md`.
6. **Tests:** owner-only access; the cross-owner privacy rule; ordering; Markdown rendering; large-trace pagination or streaming.

## Checks
`pnpm -s check`; `ASW_E2E_PORT=9400 pnpm e2e:local`. Never use other ports. No `rm -rf`.

## Limits
Additive only; no new dependencies; a migration only if unavoidable. No push. Keep going until every item is done and checks pass.

## Report (≤5 lines)
Commit hash; endpoint and formats; test count.
