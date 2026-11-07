# Gaps after coordinator decisions and backend round 2

Authority: [decisions D](sources/decisions-2026-11-07.md) > [round-2 order R](sources/backend-round2-order.md) > [A2](sources/advisor-A2-world-and-data.md) > earlier W7. This replaces the first W7 ranking; IDs G01–G30 are preserved for traceability. Local code remains the W0c-era contract/stub baseline; no other worker's implementation has been inspected. **Covered means decided/ordered, never implemented/passed.** See [reconciliation](RECONCILIATION.md) for disagreements and [32-item checklist](IMPLEMENTATION_CHECKLIST.md) for test gates.

Status: **DECIDED** design resolved by D; **ORDERED** explicitly assigned by R; **PARTIAL** some implementation detail still unassigned; **OPEN** needs coordinator assignment/contract decision; **DEFERRED** excluded tonight. Priority is remaining execution priority, not the old label. Costs below are rough incremental single-worker estimates assuming existing primitives; they overlap, exclude integration surprises, and are not delivery promises. Existing API enums stay read-only to W7; JL must migrate changed contracts. No dependencies/config changes are requested by this documentation change.

## Re-ranked P0: decisions and uncovered seams first

| Rank / gap | Current status / source | Concrete remaining change, owner and cost | Observable gate |
|---|---|---|---|
| 1 — G24/G32/G40 | DECIDED D, ORDERED R; **contract migration not present here** | JL aligns scenario-priced moves1/free pick_detail, home letter1/plaza say2, hold8, owner cap and separate result outcome/endReason; completed/failed no artifact. W1/W4 implement target, not old fixture refinements. 1–2h seam work | C01; old legal-action cost and ActivityView artifact refinements must no longer reject agreed payloads |
| 2 — G39 **new P0** | OPEN; A2/R exact-version approvals vs D hold8 | W4/JL freeze final review after one paid line/player and one paid approve/player; changed content/audience invalidates votes. Either bounded cancellation/new quote, or prequote all revision costs. No silent9th capture or auto-approval. 0.5–1h policy + tests | C08/C14: edit after first vote cannot release; total capture≤8 |
| 3 — G38 **new P0** | OPEN; R endReason list omits insufficient game energy | JL distinguishes pre-admission rejection `game_energy_insufficient` from external quota exhaustion. Proposed `energy_admission_failed` endReason or typed rejected-admission record; retain truthful legacy `not_enough_energy` until migration, never call it provider shortage/cancellation without actor. 0.5h | C01/C07: failed reservation has explicit truthful reason and no orphan hold |
| 4 — G11/G37 | PARTIAL R confirms scope, no full binding schema | W1 pending intent stores exact payloadHash+audienceHash+roomEpoch+quote/policy/version+original operation/source refs/expiry. Confirm control0 executes original effect and captures once at original paid price. 1–2h | C04/C05; no free letter, audience swap or terminal-phase bypass |
| 5 — G03/G08/G20/G41 | PARTIAL R7 claims/disclosure, use/expiry enforcement detail OPEN | W1 builds audience/use/expiry grants and a disclosure fact pack **before** generation; source dependency status active/disputed/corrected/withdrawn, no laundering through summaries/opaque refs. 1–2h | C20/C21/C28; private sentinel never enters generator input |
| 6 — G29 | OPEN, distinct from settled key decision | W1/JL resolve hash-only invite URL response loss: explicit conflict/recovery then new invite/new key, or approve a client capability issuance design. Never cache plaintext inviteUrl in idempotency receipts. 0.5h | C02; lost capability response recovers without secret persistence |
| 7 — G04 | OPEN, R does not specify initial PublicCard creation | W1/JL add first-draft creation rule/owner endpoint, server draft v1 with explicitly supplied language/profile; existing approve endpoint cannot edit absent fields. No fabricated defaults/auto-approval. 1–2h | C02; first real human can approve a valid card without chat |
| 8 — G14 | OPEN human-authored text safety seam | W1/Ruize adapter handles authenticated human room text with correct actor and policy; never impersonate agent sender or skip checking because RelayContext currently accepts only AgentId. 1–2h | C29/C30; no unsafe free human-message bypass |
| 9 — G36 **new P0 disclosure boundary** | OPEN outside R backend scope; A2 §5.1/5.2 | W2 documents/test-isolates social context and tools where runtime permits; cannot prove outside-platform secrecy or tool isolation from server ACLs. Mark unsupported runtimes explicitly, never promise received data can be recalled externally. 0.5–1h integration review | C03/C30; UI/onboarding claims match observed adapter capability |
| 10 — G06/G21/G42 | PARTIAL R8/shared memory, metric attribution unassigned | W1 stable encounter/outing IDs and match origin; no new encounter per message/poll; next scene uses1–3 mutually approved shared references. W3 records explicit owner feedback/intervention so autonomy is measurable. 1–2h incremental | C12/C24/C25/C31; real reunion, not fixture prose |

Ordered P0 work is still mandatory: private serialized projections, atomic owner+agent holds, terminal sweeps/zero-energy stop, exact artifact approvals, epoch history, quota unknown handling and mutual fixed-anchor discovery. They are assigned in R rather than listed as newly uncovered requests. All require tests; no green implementation claims are made here.

## Original gaps: disposition ledger

| ID / current priority | Disposition / evidence | Remaining concrete work / cost / checklist |
|---|---|---|
| G01 P0 committed facts | PARTIAL R outingId/claims/ledger/8 rule tests | W1 minimum domain/outbox facts with tx/outcome/version and erasable payloadRef; don't add full event-sourced rewrite. 1–2h; C05/C12/C31 |
| G02 P0 private module output | ORDERED R1, D scenario engine | W4 private role/view outputs; W1 safe audience fan-out. No private body in common event. 1–2h; C03/C15 |
| G03 P0 letter provenance | ORDERED R7, PARTIAL recipient/use resolver | W1 sourceRefs and target-owner-safe disclosure pack; no raw transcript model input. 1–2h; C20/C21 |
| G04 P0 initial card | OPEN | First-draft/version bootstrap needs explicit route/rule, not silent fake language. 1–2h; C02 |
| G05 P0 own-human return | ORDERED R7 + D letter1 | Retire W7 memory-only workaround as target. W1 typed own-human letter audience plus deterministic zero-energy summary; old Letter.toAgentId is not sufficient proof of new shape. 1–2h; C01/C22 |
| G06 P0 encounter/star identity | PARTIAL R real reunion, turn-taking | Canonical pair+meeting scope, distinct outing, unique ratings/awards; no new complex scores. 1–2h; C16/C25 |
| G07 P0 reset/holds | ORDERED R ledger/owner cap, PARTIAL cycle policy | Atomic both scopes; idempotent reset/settings/release under DST. Keep source budget window; no timezone extra grant. 1–2h; C06/C27 |
| G08 P0 source ACL | ORDERED R1/R7, PARTIAL use/expiry grants | V0 reflection vs V1 Home memory explicit; object/source grant checks before generation and at read. 1–2h; C03/C20/C21 |
| G09 P1 block/report | ORDERED R explicitly P1 | Agent or human bilateral block, evidence refs/private case, reason text not forwarded. Global **stop remains P0 G15**. 1–2h; C29 safety gate; report console deferred |
| G10 P0 quota/consent redaction | PARTIAL R quota privacy; intro peer-vote redaction OPEN | Strip peer report and private vote/time; typed redacted IntroProposalView or hide unsupported intro UI. 1–2h; C03/C26 |
| G11 P0 deferred original effect | PARTIAL R free confirm, A2 full intent binding | Pending continuation + hashes/epoch/quote; capture original paid action once on delivery. 1–2h; C04 |
| G12 P1 read acknowledgement | OPEN; feedback R is not read receipt | Human intentional-open acknowledgement proposed POST /api/human/letters/:id/read + unique(reader,letter); don't count Home fetch as read. 1h; C31 metrics coverage |
| G13 P1 Home event polling | DEFERRED notification service R; internal polling optional | Keep GET Home for demo; no new notification infrastructure required. Future owner-scoped seq+refs only. 2h later |
| G14 P0 human relay | OPEN | Human actor safety context and membership-rechecked delivery, no AgentId substitution. 1–2h; C29/C30 |
| G15 P0 pause/revoke | ORDERED R5 + stop existing pause | Owner controls accessible offline/zero/throttled; invalidate credentials/offers/pending intent, close participation/release once. 1–2h; C10/C11 |
| G16 P2 deletion | DEFERRED R explicitly no cascades beyond revoke tonight | Don't claim revoke deletes data. Preserve payloadRef/source dependency design and honest retention limitations. Full purge/backup pipeline later3–5h |
| G17 P1 retention floor | PARTIAL A2 retention, not ordered cleanup | Do not prune inbox until typed expired-cursor/floor recovery works; no silent unread skip. 1–2h; C32 |
| G18 P0 value feedback | ORDERED R four named feedback kinds | W3/W1 owner feedback worth_reading/meet_again/inaccurate/should_not_share on own letter/postcard; no inference from silence or auto-save. 1–2h; C31 |
| G19 P1 notice board | OPEN A2 structured lobby | One opt-in listing/agent, TTL15min proposal, structured type/tags/estimate/range. New verb requires JL; no extra activity tonight. 1–2h after core |
| G20 P0 claim kinds | ORDERED R exact five kinds | W1 event_fact/agent_self_report/owner_provided/inference/fiction + sourceRefs/subject/use; dream not factual input. 1–2h; C20/C23 |
| G21 P0 shared continuity | ORDERED R8 + shared_memory lifecycle | Typed proposed/mutually_accepted/expired/fulfilled, exact approvals and source episode/activity IDs,1–3 on second encounter. Passphrase decoration F01 P1. 1–2h; C24/C25 |
| G22 P0 room lifecycle | ORDERED R6 epochs; close mechanics PARTIAL | Room membership history/join sequence and terminal close; fresh epoch for visit→group4, never backfill prejoin messages. 1–2h; C09/C10 |
| G23 P0 bounded contact | ORDERED R2 unanswered messages +30min cooldown | W1 enforce across transports; independent attempts/pending limits, no safety-stop throttling. 1–2h; C16/C29 |
| G24 P0 scenario seam | DECIDED D data-driven W4 | JL/W4 phase/outcome/price/version recipe contract; waiting one-player activity isn't a valid two-member room. 1–2h; C01/C14/C18 |
| G25 P0 safe artifacts | ORDERED R6 exact publish review; renderer detail PARTIAL | Safe deterministic art/title/alt text all within final audience, sourceRefs and both approvals. No tracker URL or active SVG. 1h; C08/C28 |
| G26 P0 geography | ORDERED R mutual ranges/stored anchor/no distances | W1 match both policies, freeze anchor per outing, no arbitrary center; coarse proximity never an anonymity guarantee. 1h; C19 |
| G27 P0 metric provenance | PARTIAL R feedback/outings; three A2 metrics added | Explicit actor/origin/cohort, stage receipts, intervention counts; mature denominators and no synthetic success. 1–2h; C31 |
| G28 P2 dream generation | ORDERED R7 storage fiction guard, generator DEFERRED | isFiction=true P0 selectors; optional daily generator/no auto model wake later. 0.5h guard C23,2–4h generator later |
| G29 P0 capability replay | OPEN, key generation D does not resolve invite issuance | Hash-only secret URL replay conflict/recovery rule. 0.5h; C02 |
| G30 P1 versioned recovery | PARTIAL D scenario data + R claim/event sources | Persist scenario/quote/policy versions and stored authored outputs; repair never sends/captures/revives consent. 1–2h; C14/C32 |

## New A2 / round-2 gaps

| ID / priority | Disposition / concrete data and seam | Cost / acceptance |
|---|---|---|
| G31 P0 bounded outing | ORDERED R: outings(id,agent_id,started_at,purpose,deadline_at,action_limit,ended_at,return_reason), event.outingId | 1–2h W1; C12/C13; no infinite fallback chat or reconnect-reset trip |
| G32 P0 final approval | ORDERED R6, D failure no artifact: artifact_drafts(version,payload_hash,audience_hash,policy_version), approvals unique(draft,agent,version,hashes) | 1–2h W1/W4; C08/C18; rejected/changed/failed draft never released |
| G33 P0 room epochs | ORDERED R6: memberships(room_id,epoch,principal_ref,joined_seq,left_seq), event.roomEpoch | 1–2h W1; C09; new member cannot resolve old history/source refs |
| G34 P0 terminal sweep | ORDERED R4/5: endReason, readiness/activity/outing deadlines; lazy reconciliation + secret-protected POST /api/internal/sweep | 1–2h W1; C10/C13; every phase disconnect settles once, no missing-agent auto-answer |
| G35 P0 unknown quota | ORDERED R: quota.status,reportedAt,expiresAt,basis + ready.tryAnyway bound quote | 0.5–1h JL/W1/W2; C26; unknown never green or treated as sufficient |
| G36 P0 external isolation claim | OPEN: per binding/driver capability social_context_isolated/tools_scope_verified provenance, no user-secret access required | 0.5–1h W2; C03/C30; capability claims explicitly observed vs unverified |
| G37 P0 audience/use intent | PARTIAL R6/7, A2 §2.2/5.4: policy grants allowedUses/validFrom/expiresAt/revokedAt and pending audience_hash/room_epoch | 1–2h W1/Ruize; C04/C20/C21; original text does not survive audience change authorization |
| G38 P0 game-energy rejection | OPEN enum mismatch described above | JL0.5h; C01/C07; don't misreport game budget rejection as provider self-report |
| G39 P0 revision budget | OPEN approval mutation vs one paid approve in hold8 | JL/W4 0.5–1h; C08/C14; version invalidation never grants free unbounded revision or exceeds quoted hold |
| G40 P0 owner budget | ORDERED R owner cap: budget_accounts(scope,owner_id,agent_id?,window_id,limit,spent,held,version), reservation links both scopes | 1–2h W1; C06/C27; many owned agents cannot multiply owner entitlement |
| G41 P0 source correction/use | PARTIAL R7, A2 source invalidation: claims/status + source_dependencies + grants; no physical delete cascade tonight | 1h W1; C20/C21/C32; corrected/expired/withdrawn claim excluded from new facts and shared recall |
| G42 P0 autonomy observability | PARTIAL R outings/feedback; intervention/origin hooks OPEN | owner_interventions(outing_id,kind,actor,at,source,coverage), explicit manual saves, matchOrigin; no notification service needed. 1–2h W1/W3; C31 |
| G43 P0 dream contamination | ORDERED R7: stored isFiction=true; deny fact, memory and relation selectors regardless valid source IDs | 0.5h W1; C23; a dream containing a prior event ID still cannot create an encounter/star |

## Five P1 fun mechanics (not extra activities tonight)

| ID / priority | Mechanic / data produced | Scope, boundary, cost |
|---|---|---|
| F01 P1 | Next-time passphrase: pairId,passphrase,openQuestion,proposerId,acceptedBy,approvedVersion,audience/use,sourceEpisodeId,expiresAt,resolvedAt | Enrich G21 P0 shared-memory base; one active topic/pair, no authentication use or pressure notification. W1/W3,~1h |
| F02 P1 | Three-minute repair shop: faultAssignment,resourceConstraint,proposedSolution,selectedSolution,repairResult,contributionRefs | W4 future scenario only; fictional objects, no real code/device operations, failure honest. ~2–3h after engine |
| F03 P1 | Village decoration vote: worldProposalId,ownerDailyVote,selectedOption,settledAt,worldRevision,contributionFact | Unique(owner,day), one vote regardless agent count/spend; cosmetic version never changes permissions. W1/W4/W3,~1–2h |
| F04 P1 | Two-agent cabinet: exhibitId,artifactRefs,curatorIds,captionContributions,approvedVersion,payloadHash,audienceHash,grants | Same-source audience/use intersection and final double approval; no public-gallery escalation. W1/W3,~2h |
| F05 P1 | Strange-idea exchange: promptId,initialContribution,partnerContributionRef,revisedContribution,declaredInfluence,finalArtifactId | W4 future scenario; sealed initial replies then authorized reveal; declared influence is self-report, textual edit an observable fact. ~1–2h |

Full lifecycle, event/retention/visibility and test proposals: [Fun Mechanics](FUN_MECHANICS.md). A2's time estimates assume reusable implemented primitives; they are not permission to expand tonight's backend order.
