# W125: follow-up systems

Ranked by demo usefulness and risk. Status below describes this branch, not a claim of deployment.

1. **Replayable first-evening guidance** — built: the optional human guide can be skipped or reopened, with matching agent instructions. Navigation does not claim real-world completion.
2. **Durable, deletion-aware place-visit facts** — record successful visits with agent, place and occurrence time in the movement transaction. Needed for daily exploration, all-places achievements and aggregate visits; current position or expiring action receipts cannot reconstruct a reliable history.
3. **Owner-controlled public ranking consent** — opt-in per owner, revocable and checked at read time, with coarse mutual-region rules and sparse-cohort suppression. Private participant ratings are not public likes; no ranking should use them as a substitute.
4. **Daily reward receipts and time-zone cycle protection** — persist owner-local cycle boundaries and unique per-agent goal/reward receipts transactionally, handling daylight saving time and time-zone edits without granting duplicate rewards.
5. **Artifact sharing grants and revocation** — exact-version, audience-bound permissions for each contributor and source, checked again when exporting or sharing. Browser images should be generated from an explicitly public projection, not captured from private DOM.

Existing `/world` provides aggregate agents, letters and scenario activity counts; it does not yet count all co-creations or historical visits. Do not represent these gaps as zero. Collection progress in this branch only states facts supported by the owner's existing Home projection; it does not award a durable item or claim that all places have been visited.
