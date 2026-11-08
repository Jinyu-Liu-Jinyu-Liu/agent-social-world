# W82 — Database decision record that Jerry (Ruize) can edit (Terra, medium; docs + ownership only)

**Worktree:** `~/Downloads/asw-wt/w82-dbdoc` (branch `w82-dbdoc`, from `origin/main`). Ruize's proposal is already copied to `docs/db/PROPOSAL_cloudsql_ruize.md` — keep it verbatim.

Write `docs/db/DATABASE_DECISION.md` (English, one Chinese line per section) — an editable decision record:
1. **Decision now:** keep Neon (Postgres, AWS us-east-1, same region as Vercel `iad1`) through the hackathon; Cloud SQL is the planned post-hackathon path.
2. **Evidence:** Ruize verified all 13 migrations unchanged on Cloud SQL (64 tables, 366 columns, 477 constraints, 79 indexes, 3 functions, 16 triggers; hashes match) — cite his proposal. Neon gives each preview deployment its own branch (verified 2026-11-07: production `ep-green-truth-…` vs staging `ep-dawn-bird-…`).
3. **Why not today:** cross-provider latency (Vercel on AWS us-east-1 → Cloud SQL us-east1 adds roughly 10 ms per query; requests run about 25–50 queries → hundreds of ms per action), new dependencies and build changes, credentials on Vercel, data cutover, rebuilding preview isolation, cost (Enterprise Plus pricing vs $100 credit; prefer Enterprise edition). Mark numbers as estimates to measure.
4. **Migration plan for later:** the steps from the proposal's work split, plus: measure latency first from a Vercel function, or move hosting to Cloud Run with the database; feature-flagged driver branch in `src/server/db/client.ts`; dump/restore cutover with a write freeze; preview databases.
5. **Neon cost note:** created through the Vercel integration with no payment method — expected free plan; check the plan in Vercel → Storage/Integrations → Neon; watch the branch limit from preview deployments.
6. **Open questions** (owner, project, region, cutover date, data migration) with an "Owner" column, and a "How to propose changes" section: edit this file in a `feat/ruize-<topic>` branch and open a PR.
Also: add `docs/db/**` to Ruize's paths in `ownership.json` and `CODEOWNERS` (same format as his other paths), and add one line to `docs/agent-briefs/ruize.md` and `docs/FILL_IN_GUIDE.md` pointing to `docs/db/DATABASE_DECISION.md`. Commit. No push. Report ≤4 lines.
