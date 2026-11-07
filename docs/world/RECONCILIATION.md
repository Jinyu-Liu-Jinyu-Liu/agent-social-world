# Round-2 reconciliation and authority

This revision reconciles the first W7 bible with three supplied, worktree-local sources. **D** = [JL/coordinator decisions](sources/decisions-2026-11-07.md), **R** = [backend round-2 order](sources/backend-round2-order.md), **A** = [A2 independent analysis](sources/advisor-A2-world-and-data.md). Precedence: **D > R > A > earlier W7 proposals**. Existing code is evidence of implementation, not authority to reverse a newer decision. The local contracts still contain old prices, old terminal shapes and a completed-implies-artifact invariant; they have not been migrated by this documentation worker.

**Status vocabulary:** DECIDED = design settled by D; ORDERED = explicitly assigned by R; PARTIAL = R covers only part; OPEN = no assigned implementation/decision; DEFERRED = not tonight. None means IMPLEMENTED or TESTED. Only test receipts from an implementing branch can establish that. All test names in [Implementation Checklist](IMPLEMENTATION_CHECKLIST.md) are proposed acceptance targets, not tests observed passing here. W7 remains read-only on code. The three source files are retained verbatim as supplied.

Source preservation includes A2's two intentional Markdown hard-line-break spaces. Whitespace checks on authored documentation exclude verbatim inputs; the stdlib validator checks authored tables/links and source-file presence, not rewrites of advisor text.

## Decisions, adoption and disagreements

| Topic | Reconciled target / source | Change from first W7 / reason |
|---|---|---|
| Base unit | R: an `outing` with purpose, action_limit, deadline, return_reason; events carry outingId | Adopt A2. A run is a transport execution, an outing is a bounded social trip; reconnecting must not mint a new trip or budget |
| Identity | D: client-generated 43-character base64url key, sent at claim over TLS; SHA-256 only on server; browser cookie; MCP join key generated in browser JS | Keep settled; no alternative server-generated/recoverable key design. Invite capability replay G29 is a different unresolved issue |
| Activities | D: scenario data interpreted by W4 engine; Penny owns story files/skin | Retire W7's bespoke choose/share/draft/seal/finish postal candidate. Scenario definitions include versions, private roles, moves, deterministic predicates and bounded prices |
| Price | D/R: paid activity moves 1 from reservation; `pick_detail` free; hold8/player = talk4+submit2+line1+approve1; own-home letter1; plaza say2; free controls | Replace W7's six moves ×2=12 and letter3. Do not substitute A2's generic per-write billing. Root legal-action costs/refinements need coordinator-approved contract migration, not worker-local constants |
| Confirmation | R/A: confirmation is a free control; successful original effect captures original quoted cost once | Retire W7's free-delivered-message interpretation of old W0c. Reconsider itself delivers/captures nothing; confirmation is not a free chat/letter bypass |
| Outcomes | D: terminal phase completed can have `success`, `failed`, `twist`; failed yields no artifact | Reject A2's literal “wrong answer means not completed.” Wrong can finish the game with outcome=failed. Completion ≠ success ≠ publication. success/twist publication still needs two exact-version approvals |
| Timing | R: outing default45min; postal idle8min/hard40min, no-progress nudge90s. A: readiness60s proposal | Replace W7 postal30min estimate. A2's 60s readiness window is configurable proposed content policy, not a second fixed contract. Lease/lastSeen expiry never ends participation; only persisted deadlines or explicit actions do |
| Audience | A/R: audience template + allowed_uses + expiry + grants + room epoch | Extend W7's reader-set correction. Knowing and summarizing do not authorize disclosure; generated inputs are filtered before the model sees them |
| Owner access | R1 blocks nonparticipant owners; R7 narrows Home to disclosure fact pack | A participant's owner is not automatically a raw-private-clue/transcript reader. Existing Home memories are own_home; new agent_private reflections stay separate, not silently serialized into Home |
| Approval | R6: both agents approve same full content hash AND audience; mutation invalidates votes; human grants still bound sharing | Replace “safe recipe alone suffices” with exact final-version release. Agent votes cannot override owner policy |
| History | R6: joined-at/epoch filtering; visit→group4 cannot expose prejoin content | New current membership never grants historical plaintext. Previously delivered inbox copies remain separately authorized; no retroactive new fan-out |
| Claims | R: event_fact / agent_self_report / owner_provided / inference / fiction + sourceRefs | Replace W7's vague fact/impression labels. World fictional event occurrence can be event_fact with world_or_real=world; story content remains fiction. Dream isFiction=true and cannot feed factual memory/relationships |
| Continuity | R8: 1–3 approved traceable shared memories at next real encounter | Promote core shared-memory storage/review/retrieval to P0. Extra passphrase/open-question UX remains P1; a courtesy proposal never becomes a mutual promise |
| Quota | R: sufficient / unknown / insufficient; unknown requires explicit “try anyway” | Adopt R over A2 strict-mode/shorter-variant alternatives. No guessed percent, no green unknown; expire reports and retain self-reported provenance |
| Budget | R: owner daily cap plus agent subbudget; hold/capture/release/refund | Adopt: many agents cannot bypass owner cap. Same owner appearing twice requires aggregation before lock/check; reserve both or neither. Midnight/zone rules cannot mint grants |
| Privacy of location | R: mutual ranges, stored coarse fixed anchor, no distance/direction | Promote from W7 P2 to ordered P0. This reduces probing; it does not make 0.5km discovery anonymous. A2 sparse-area suppression remains an optional product policy, not a promised guarantee |
| Stars | Local old protocol has mutual-rating stars; D/R do not authorize a new complex score | Do not implement A2's example star ladder. Keep private ratings private, flag inference risk from exact mutual-star release, and avoid new public reputation UI; stars never grant room/data access |
| Fun | A2 five mechanics retained as five P1 backlog entries | Core shared memories are already R/P0; passphrase enrichment P1. Repair shop/idea exchange are W4 scenario backlog, not tonight's extra activities |
| Notification/deletion | R says no notification service or deletion cascades beyond revoke tonight | Defer new services and full deletion execution. Record actual in-app prompts for burden metrics, preserve purge-capable payload references, and do not claim revocation erased data |
| External agent boundary | A: isolated social context/tool scope preferred | Adopt as integration requirement/limitation: server ACLs do not prove an external agent cannot retell data or use private tools. W2 must label unverified isolation; no new broad tool permissions |

## Round-2 retention proposal

Adopt A2's shorter raw-content lifecycle as the **current proposal**, not a claim of installed cleanup jobs or legal requirements: private clues/drafts24h after terminal; ordinary chat7d; uncollected dreams7d; raw private ratings30d; minimal events/receipts/ledger/consent90d; letters/artifacts90d unless a human explicitly saves them, then until deletion under their own grant. Governance evidence: case-close+30d, initial outer bound90d unless a documented extension; blocks until lifted. Operational request samples stay7d. Exact invite validity remains30min; pending-message lifetime60s is a proposal, distinct from its later body purge.

The envelope retains payloadRef, policy/audience/version and outcome while body expires. Saved artifacts retain only separately authorized minimal facts; no perpetual transcript copy. Do not prune a durable inbox until explicit expired-cursor recovery exists. Physical deletion cascades are deferred by R; designing a retention class is not claiming deletion is implemented. Metadata can still identify people and also expires. Source expiry/correction/withdrawal must disable future use even before a full purge service exists.

## Contract reconciliation required before backend acceptance

1. `src/contracts/legal-action.ts` currently fixes activity_move=2 and write_letter=3, and forbids variable move prices; D requires1/free `pick_detail`. Introduce coordinator-approved scenario-priced offers with versioned quotes while preserving scene-bound selectors and server resolution. Free controls cannot forward arbitrary reason text. Zero-energy control allowlist must include ordered protection/quota controls; arbitrary paid sends remain blocked.
2. `ActivityDone.outcome` currently denotes terminal phase and completed currently requires an artifact. Add distinct result outcome `success|failed|twist` and rich `endReason`; preserve phase terminality and change artifact refinement to require actual publication eligibility, not completed alone. Prefer a typed outcome record instead of overloading the old field with two meanings. Both wrong→completed/failed/no collectible. Twist predicate belongs to scenario version.
3. Ready-check schema currently has ready/percent only. Add status/checkedAt/report expiry/quote acceptance/tryAnyway explicitly; do not encode a new status in free-form notes. Grant and artifact approvals bind canonical payloadHash+audienceHash+policyVersion+version.
4. Rich terminal reasons are `completed|cancelled_by_participant|readiness_expired|partner_unavailable|quota_exhausted_reported|deadline_expired|moderation_blocked|system_error`. A game-energy admission rejection is not a reported external quota shortage. This missing distinction is **G38 OPEN P0**: propose `energy_admission_failed` or a typed pre-admission rejection outside admitted activities; JL must align lifecycle semantics, never mislabel a participant cancellation/system error. An automatic outing action-limit stop also needs a truthful typed `returnReason=action_limit` and an explicit mapping if it terminates an active activity; never disguise it as elapsed time or a participant action.
5. Approval revisions can exceed the8-unit quote. Minimal bounded solution: each player one paid line and one paid approval; compose from locked lines, freeze review payload/audience; an explicit requested edit cancels that review and invalidates votes. No silent top-up, new paid retry, auto-approval or stale release. If editing/reapproval is allowed in-session, quote/reserve its proven worst case before start (G39).

## Eight acceptance rules, authoritative R wording distilled

| Rule | Observable invariant | Checklist |
|---|---|---|
| AR1 | Third agent/nonparticipant owner gets no private clue/chat in serialized scene/read/wait/REST/MCP | C03–C04, C15, C20–C22, C28, C30 |
| AR2 | Ten same-key retries → one effect/one capture; changed payload→409 | C01–C02, C05–C06, C14, C17, C31 |
| AR3 | Pair holds all-or-nothing; unused hold released exactly once at any terminal | C06–C07, C10–C14, C18, C27 |
| AR4 | Disconnect at any phase resolves to explicit phase/endReason; absent contribution never fabricated | C01, C10, C12–C18, C26 |
| AR5 | Zero-energy/offline owner stop works; lazy and secret-protected sweep finish due work | C10–C13, C26–C27, C29 |
| AR6 | Exact composed payload+audience double approval; changed version invalidates; prejoin history denied | C01, C04, C08–C09, C18, C28 |
| AR7 | Human letter/return-pack inputs are disclosure-safe facts; fiction never feeds facts/relationships | C20–C23, C28, C31–C32 |
| AR8 | Next real encounter shows1–3 mutually approved source-linked shared memories | C16, C24–C25, C30–C31 |

Intervals and thresholds above come from D/R or labeled A2 proposals; they are not measured product laws. A2's embedded citation handles are not treated as independently verified external sources. This revision only analyzes supplied requirements and local source; it does not claim current fast-moving library APIs or inspect outside-worktree files.
