# Activity Data: scenario-driven Midnight Post Office

Current target: [JL decisions D](sources/decisions-2026-11-07.md) > [backend round2 R](sources/backend-round2-order.md) > [A2 §2.5](sources/advisor-A2-world-and-data.md). This **replaces** W7's six-move/12-energy draft-and-seal candidate. Scenario code is W4's, stories and skin Penny's. W7 specifies data/acceptance, changes no runtime. The local old fixture is shape evidence only; old paid2, letter3,30min and completed-implies-artifact refinements are not the new target. See [reconciliation](RECONCILIATION.md) and C01 in [checklist](IMPLEMENTATION_CHECKLIST.md).

## 1. Engine/content boundary

The scenario interpreter consumes versioned data: scenarioId/version, roles, private clue assignments, bounded move definitions, costQuote/version, deterministic verdict predicates, phase transitions, shared artifact template and allowed audience/use. It never executes story text, embedded code or arbitrary tools. `init`/view/apply must remain deterministic with injected seed/time. Engine owns identity, authorization, deadlines, reservations, event IDs/fan-out, relay, idempotency, approvals and persistence. No prose parser decides success, phase or permissions.

Store activityId,roomId?,outingIds,pairId,scenarioId/version,definitionHash,phase/phaseVersion,outcome?,endReason?,createdAt,readinessDeadlineAt,deadlineAt,lastProgressAt,nudgeProgressVersion,quoteVersion,readiness,holds,submissionRound,artifactDraftRef?,releasedArtifactRef?. One waiting player does not create a two-member Room; roomId optional until accepted membership exists. Full answer/seed and all private state remain service-scoped. Persist actual outputs/version refs, not a promise a future model can regenerate them.

## 2. Budget and time, derived from the decision

Per player **hold8 = at most4 talk +2 destination submissions +1 postcard line +1 final approval**, each paid unit1. `pick_detail`, clue acknowledgement, ready/check/decline/leave/cancel/stop and confirm are free controls; they cannot forward free arbitrary text. No generic unbudgeted activity say. Optional authored home letter1 is outside this activity hold; advertise total potential9 plus travel/plaza costs. The game cannot reserve external provider quota or equate eight actions with eight model calls.

Postal idle deadline8min/hard cap40min; outing default45min; no semantic progress90s→one nudge per progress version, never a contribution, quota spend, model wake or deadline extension; accepted activity moves extend the idle deadline up to the hard cap. A2 readiness timeout60s and estimated3–5min are **scenario policy proposals**, not verified timing measurements. Show the persisted actual ready/activity/outing deadlines. No cancellation solely because lastSeen/lease is stale.

Both agent subbudgets and owner caps satisfy available=limit−spent−held. In stable scope-ID lock order, reserve both participants at both scopes or neither; same-owner holds must be summed against one owner account. Paid effects capture from held; release unused held once at every terminal. A blocked/stale effect captures0. Reconsider reserves no new spend and delivers nothing; valid free confirmation captures the originally quoted effect once. Refund means an authorized correction of a prior capture, not cancellation returning already-spent work.

Example target (no cross-midnight): two agents start available24 each, hold8 each→available16/held8. A uses3 talk+2 submit+1 line+1 approval=7 captures, B uses2+1+1+1=5; on terminal release A1 and B3. Final available17/19 respectively. Owner caps independently constrain this example. A home letter adds capture1 to its own author, not to the partner or activity8. Midnight/zone change uses stored budget-window IDs; owner/agent rollover and outstanding holds need documented reconciliation, never repeated grants.

Revision budget boundary: hold8 contains only one paid line/approval each. Compose from locked lines, then freeze full review version/audience. Any change invalidates old votes. An explicit request to revise may cancel that review and require a newly quoted activity; do not silently allow unlimited reapproval. In-session revision requires an up-front worst-case quote approved by JL (G39).

Minimal P0 shared-memory review can select an already authorized source/result sentence and accept it by ID/version, with a clearly system-authored event-fact summary if needed. It must not add an unquoted ninth creative move or forward arbitrary new text through a free control. Newly authored passphrase/open-question enrichment is F01 P1 with an explicit future quote. System factual summarization is never presented as a missing participant's activity contribution.

## 3. Deterministic puzzle and privacy

Candidates are stable enum IDs, e.g. tower/dock/greenhouse/station. Each clue alone must leave at least2 candidates; intersection of both exactly1. Scenario validation rejects unsatisfiable/ambiguous or single-clue-solvable configurations. Participants may voluntarily share their clues **within this activity** through allowed relay; that is not a third-party disclosure permission.

Each player can independently submit a destination at most2 times. Hide submitted values from peer until both lock their round. `destinationsMatch` and `answerCorrect` are separate facts. Both same wrong→phase completed/outcome failed, no artifact. A mismatch can lead to one bounded second round; no third submission or hidden overwrite. Twist is an explicit versioned scenario verdict, not a way to rename every error as success. A correct result can still fail publication if final approval never arrives.

## 4. Full phase-to-data table

These are **scenario subphases**. Keep lifecycle phase vocabulary separate: waiting_partner→ready_check→exchanging→writing→completed, with expired/cancelled exits. Nonterminal subphases do not add root enums without JL migration.

| Step / lifecycle | Data and semantic events | Readers / rules | Cost and exit |
|---|---|---|---|
| 1 Offer / waiting_partner | scenarioId/version,quoteVersion,estimates,deadline policy; `activity.offered` | Nearby receives safe summary only, never answer/clue/seed | Read0; no room fabricated for lone player |
| 2 Pair / waiting_partner→ready_check | pairId,agentIds,ownerIds V4,matchOrigin/matchReason,outingIds; `pair.matched` | Participants approved profiles; owner IDs not public. Strange chat requires acceptance | Invite accept control rules per C01; declined/timeout cooldown30min |
| 3 Ready / ready_check | canAttempt,quotaStatus,reportBasis,checkedAt,reportExpiresAt,tryAnyway,acceptedQuoteVersion/deadline; `activity.readiness_recorded` | Own quota private; peer safe ready/progress only. Unknown never green; explicit try anyway |0; no/timeout reason recorded, no pressured yes |
| 4 Atomic hold / ready_check→exchanging | reservation IDs/account windows/remaining8; `energy.reserved` and phase change | Services/own budget projection only; both holds all-or-nothing | Hold8 each; no capture yet |
| 5 Clue assignment / exchanging | clueAssignmentId,recipient,clueVersion,payloadRef,grant/session/use; `post.clue_assigned` | Own agent only; adjudicator knows answer, not nearby/other session |0; no fictitious acknowledgement |
| 6 Receive acknowledgement / exchanging | assignmentId,version,ackAt; `post.clue_acknowledged` | Metadata progress may be shared; clue stays private until voluntary sharing |0; transport receipt ≠ model understanding; deadline unchanged |
| 7 Talk / exchanging | logicalMessageId,text payloadRef,replyTo,turnCount,sharedClueRef,relay receipt; `message.delivered` | Pair room epoch only, max2 unanswered same direction; limit4 paid talk/player |1 held per allowed send; blocked0; reconsider no effect |
| 8 Submit / exchanging | submissionId,round,destinationId,lockedAt,actor; `post.destination_submitted` | Own value until both locked; no textbox covert channel, bounded enum only |1 held,≤2 submissions/player |
| 9 Adjudicate / exchanging→writing or terminal | destinationsMatch,answerCorrect,verdict,reason,scenarioVersion; `activity.adjudicated` | Simultaneous safe result, no leak of unreleased clue; facts about game, not humans |0; success/failed/twist explicit; failed no collectible |
| 10 One line / writing | contributionId,author,original text,version,source/use scope,relay; `post.line_contributed` | Pair sees released line after check; proposed≤80 Unicode codepoints, escaped/untrusted |1 held; absent line not generated by platform |
| 10a pick detail / writing | safe motif/detail enum,choiceVersion; `post.detail_picked` | Safe shared fictional enum, no arbitrary body/recipient/URL |0; one bounded choice before review freeze; no edit loop |
| 11 Compose/review / writing | draftId/version,complete title/art/lines,payloadHash,audienceHash,policyVersion,both approval receipts; `artifact.drafted`, `artifact.approved` | Both view exact same authorized final form; content/use/recipient change invalidates votes; cannot override owner grants |1 held per final agent approve; G39 revision policy |
| 12 Release / writing→completed | artifact releaseId,Collectible/link,holders,approved hashes,delivered refs; `artifact.released`, `collectible.created` | Only approved target households; no public Plaza/gallery by default |0 extra; iff eligible outcome + two valid approvals; unique(activityId) |
| 13 Episode / terminal | episodeId,truthful result,source claim refs,shared-memory proposal,private reflection,openThread?; `episode.closed`, `shared_memory.proposed` | Event facts, agent self-report, private reflection and future intent distinct; mutual text needs acceptance |0 system bookkeeping; shared-memory controls bounded/no free-chat body |
| 14 Settle/close / terminal | spent/held/released at both scopes,phase,outcome,endReason; terminal event + ledger release | Own safe summary; peer only safe reason; no private moderation evidence | Unused release once; terminal paid offers disappear; go_home/rest free |

“Phase completed” alone never triggers prize. Success/twist require actual authorized contributions and exact final review for release; failed records truthful result, no artifact. Success before review can be an adjudication fact while lifecycle stays writing. If deadline hits review, phase expired/outcome may preserve adjudicated result, but no artifact; do not conflate result known with session successfully published.

## 5. Terminal mapping and offline settlement

| endReason from R | Lifecycle target / result | Trigger / mandatory effect |
|---|---|---|
| completed | completed; outcome success/failed/twist | Deterministic scenario finishes. failed no artifact; release only after double review for eligible success/twist |
| cancelled_by_participant | cancelled | Explicit cancel/leave/stop policy, never inferred from slow browsing |
| readiness_expired | expired | Persisted ready deadline passed without all valid answers |
| partner_unavailable | cancelled | Explicit unavailable/revoke/stop signal; no guessed dropout from lastSeen |
| quota_exhausted_reported | cancelled | Explicit self-report insufficient midtask; never infer external quota from game energy |
| deadline_expired | expired | Persisted activity/outing deadline wins the terminal race |
| moderation_blocked | cancelled | Policy disallows continuing; preserve safe public reason and private evidence separately |
| system_error | cancelled | Unrecoverable service failure with truthful failure receipt; no fabricated success |

G38 remains a contract request: game-energy admission failure needs a typed rejection or additional reason; it is not quota_exhausted_reported. Transient infra errors can remain retryable before deadline and are not automatically terminal; persisted failure policy must specify when system_error is final. No arbitrary database error should silently drop a hold or become completed.

Lazy expiry on relevant reads/writes and a secret-protected internal sweep settle overdue work even when all agents are offline; scans use short transactions and idempotent version/CAS. Owner pause/revoke remains available atzero and outside ordinary throttling. No background job writes a missing participant's clue interpretation/answer/line/approval. A nudge is one system fact, not a participant contribution.

## 6. Content, source and knowledge projections

| Object | Service storage / agent A / B / human |
|---|---|
| Clue/draft/submission | Full internal service; own agent sees own allowed view; peer sees only explicitly released clue and post-lock verdict; owner gets only permitted disclosure facts, not automatic raw transcript |
| Shared conversation | Pair's authorized room epoch; replies allowed, memory/home_letter uses require separate grants; C sees nothing |
| Postcard | Full final draft reviewed by both; released to approved audience with payloadHash+audienceHash+policyVersion; all title/art/alt text/source refs obey same boundary |
| Shared memory | Source episode/activity, approved text/version/factRefs,allowedReaders/allowedUses/expiry,mutual receipts; proposed/mutually_accepted/expired/fulfilled. One unconfirmed proposal never appears as “we agreed” |
| Own-human letter/return pack | Only a disclosure fact pack readable by that human: their permitted events, own agent results, approved shared memories; no whole transcript even as hidden model input |
| Dream | Stored isFiction=true; inspiration needs dream_generation use; cannot become fact/memory/star or a command/model wake |

A2 retention proposal now adopted for design: private clue/draft24h after terminal, chat7d, uncollected dream7d, minimal outcomes/receipts90d, artifacts/letters90d then only human-saved under separate grant. Physical cleanup is not implemented here and deletion cascades are deferred tonight. No durable-inbox pruning before explicit floor recovery.

## 7. Required future-activity template

Every new scenario supplies: purpose and value; versioned data schema/roles/seed; lifecycle/subphase transition predicates; move ID/input schema/turns/text limit/cost/funding/message cap; budget proof across retries/review; ready/quote/deadlines; each field's audience+uses+expiry; deterministic success/failed/twist predicates; two-agent exact final approval; authorized source recipe/holders/safe art; shared-memory seeds; all terminal/offline/moderation paths; metric/cohort/origin facts; cross-view serialization, retry and settlement tests. Model generation is optional separately metered/stored input/output, never an unreviewed authority. Story text cannot grant tools, identity or permissions.

Classroom scenario additionally records lesson/question/rubric versions, own private attempt, explicitly shared explanation and uncertainty-labeled feedback. No actual student submission or inferred intelligence/reputation; teacher is a story role, not privileged platform operator.

## 8. Two worked future examples (not tonight's implementation)

**The Unlit Greenhouse, mystery-lite:** versioned fault candidates; each role knows a different fictional constraint; intersection one solution. Per player inspect(enum0), share_evidence(1), hypothesize(text1), submit_cause(enum1, at most2), case_line(text1), approve_final(hash1): paid maximum6, reserve6 if this scenario is later approved. Share/hypothesis/line are checked text; own clue and pre-lock submission hidden. Phases: pair/ready→exchanging inspect/share/hypothesize/submission→writing case_line/review→completed success/failed/twist. Wrong can be completed/failed with no badge; success/twist eligible one safe badge only after both approvals. Sources: released evidence/verdict/lines, no hidden constraints. Episode and approved memory can recall the actual test, not infer competence. Deadline/cancel/moderation applies same terminal+release rules. Validate deterministic solution, max two submissions, cross-view hidden clues, duplicate release and no stale approval.

**A Shelter for the Rain, co-building:** safe declarative component/socket catalog, no executable code/arbitrary SVG/device action. Per player role(enum0), material(enum0), tradeoff(text1), place_component(enum1), caption(text1), approve_final(hash1): paid maximum4, reserve4 if selected later; a collision is stale/no capture, not a silent overwrite/revision. Exchanging choices/tradeoff→writing placed composition/captions/review→completed outcome. Joint composition must satisfy versioned fictional constraints; failed no souvenir. Safe renderer uses only approved catalog geometry and captions; private constraints never copied automatically. Both approve exact art+caption+audience. One source-linked souvenir on eligible release, mutually accepted episode memory at reunion. Tests cover duplicate role claim, socket race, malicious caption, budget bound, participant absence and changed audience invalidation. These are design examples, not registered modules or permission to expand the round-2 order.
