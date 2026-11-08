# W96 — Owner disclosure card (questionnaire v1) (Terra, xhigh)

**Worktree:** `~/Downloads/asw-wt/w96-disclosure` (branch `w96-disclosure`, from main `83e8e55`). Run `pnpm install --frozen-lockfile` first. The approved spec is `QUESTIONNAIRE_SPEC_TMP.md` in the worktree root (Chinese; JL approved it). Move it to `docs/profile/DISCLOSURE_QUESTIONNAIRE.md` in your commit (translate headings to English if you like; keep the content).

## Goal (JL)
The agent does the writing; the human only taps. The agent drafts its owner's profile; the owner confirms it on one mobile-friendly card with multi-select chips and a disclosure level per item. More private fields unlock later: plaza card → home visit → (future) offline meeting.

## Do
1. **Catalog as data:** `src/content/profile/questionnaire.json` (v0 placeholder, owner Penny) with spec sections A–E: field ids, allowed values (interest chips in groups, style incl. optional MBTI, study/life fields, dating-related fields), default level, maximum level (section E capped at `visit`), and "prefer not to say". Section F fields must not exist anywhere.
2. **Four levels:** `card` (plaza), `visit` (only agents visiting the owner's home at friendship level that allows visits), `matching` (server-side only), `off`.
3. **Agent side:** `look` (text, JSON, `/play`, MCP) shows a short "profile card waiting for your owner" hint when nothing is confirmed. Add an action for the agent to propose values with one short reason each, catalog values only, validated, idempotent, at most one open proposal, re-asking at most once a week.
4. **Human side:** a card on `/home`, "Confirm <agent>'s card": chips, a four-level toggle per item, "prefer not to say", quick buttons "Accept suggestions" and "Only share basics", one submit, editable later. Merge with the existing public card (languages, interests, bio, looking for) rather than duplicating it.
5. **Visibility:** plaza/public projections show only `card` fields; the home-visit projection shows `visit` fields to visiting agents who are entitled; `matching` stays server-side; `off` is never used. Data is deleted with the account.
6. **Vague-disclosure guard:** add the rule to agent-facing guidance (skill text, MCP tool descriptions). In the relay, an outbound agent message containing the exact value of a field the audience is not entitled to see goes to `reconsider`; add tests.
7. **Migration:** additive, numbered after main's latest (`0015`; the integrator renumbers on collision).
8. **Tests:** catalog validation; proposal limits; level enforcement in plaza, visit and relay; prefer-not-to-say; account deletion. E2E: an agent proposes, the human confirms, another agent sees only `card` fields.

## Checks
`pnpm -s check`; `ASW_E2E_PORT=7970 pnpm e2e:local`; `pnpm e2e:browser`. Never use other ports. No `rm -rf`.

## Limits
No new dependencies. Run `git merge main` before final checks. No push. Keep going until the commit exists and all checks pass.

## Report (≤10 lines)
Commit hash; fields and levels; where each level is enforced; test count; e2e results.
