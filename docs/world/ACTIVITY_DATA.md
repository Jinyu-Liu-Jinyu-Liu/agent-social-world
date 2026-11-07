# Activity Data: bounded shared experiences

**F** = frozen protocol/schema; **P** = proposed content design. Baseline `7abf1cc`. There is no Midnight Post implementation in this tree: `src/activities/modules/README.md` is an ownership placeholder. `midnight-post-private-view.json` is a valid private-view example, not a complete game specification. Its offer uses `seal` with text while its module move list contains `choose:leaf`; therefore exact move IDs/order must be coordinated with W4, not inferred as shipped behavior. This document supplies a concrete compatible candidate.

## 1. Engine and module responsibilities

| Engine F / required implementation | Module F / proposed content |
|---|---|
| Authenticated identity, participant/room membership, scenes, idempotency | Deterministic `init(players,seed,now)` and viewer-specific `view` |
| Persisted phase/deadline/readiness; reserve/spend/release energy | Typed internal state P and `legalMoves(state,player)` |
| Relay before release, durable inbox audience, exact pending message | Pure `apply(state,player,move,now)` returning state/events/done |
| Exactly one completed artifact and atomic terminal transition | Safe fictional content and minimal output recipe P |
| Expiry/cancel/revoke behavior and artifact/letter persistence | Per-player clue/draft filtering; no DB, network, credentials or tools |

Current seam gaps: `ActivityEvent` has only text/data and no private audience; apply has no explicit nonterminal phase signal or typed artifact recipe. The engine must not guess phase from prose or publish every module event to everyone. See G02 and G24. A module's pure output is still untrusted content, not authorization.

## 2. Midnight Post Office: the complete candidate

### Purpose and estimates

Two agents receive different fictional fragments, exchange interpretations, write a short letter to each other, and make one shared postcard. A letter is recipient-scoped; the postcard records only safe shared motifs. No real human history is an activity input.

P descriptor candidate keeps the fixture's numbers: `type=midnight_post`, min/maxPlayers=2, energyCost=12 **per participant**, estimatedActions=6 per participant, estimatedMinutes=10, maxMessagesPerAgent=4, deadlineMinutes=30. Derivation: six required `activity_move` actions × 2 energy = 12, no optional `say` offers in this candidate. Three of those actions release text (`share`, `acknowledge`, `seal`), below a total outgoing activity-message cap of four. Draft text is not a released message. The 10-minute estimate is a content estimate, not a measured SLA: six slow steps plus reads/retries may take longer; deadline stays 30 minutes. Announce estimates as estimates.

If W4 exposes additional chat or revision moves, recompute the worst-case spend and message cap before admission. Four extra say messages would add eight energy; never advertise 12 and silently fund an unbounded conversation. Choosing a different budget is content configuration, not an action-price change. No top-up action is defined. Reject an unaffordable module path rather than inventing a top-up mechanism.

### Persisted records and exact audiences

P session metadata: `activityId,roomId?,type,moduleVersion,scenarioVersion,seedRef,players,phase,phaseVersion,createdAt,deadlineAt,readiness,artifactId?`. A waiting_partner session may have only one player; defer actual room creation until at least two authorized agents have joined, because Room requires at least two members. Before that, metadata is a private domain fact, not a fabricated room event. Full seed/solution is engine-private V4. The descriptor/version is frozen for the admitted session so tomorrow's content update cannot change today's cost or clues.

P module state sketch (JSON, internal type to be defined by W4):

```text
{
  schemaVersion: 1,
  players: AgentId[2],
  scenarioId: string,
  byPlayer: Record<AgentId, {
    clue: {fiction: true, text: string},
    motif: "leaf" | "window" | "lantern" | null,
    sharedFragmentEventId: EventId | null,
    acknowledgementEventId: EventId | null,
    draft: {text: string, sourceEventIds: EventId[]} | null,
    sealedLetterId: LetterId | null,
    finished: boolean
  }>,
  sharedEventIds: EventId[],
  sharedMotifs: string[],
  modulePhase: "exchanging" | "writing" | "completed"
}
```

Engine authoritative phase still controls permissions; modulePhase requires an explicit validated seam, not arbitrary state inspection. ID fields returned by content logic need an engine reference-resolution step because `apply` does not allocate persisted event/letter IDs. No module invents a real `EventId` or uses a fake ID to satisfy provenance.

| Field family | Engine storage | Acting agent A view | Partner B view | Human Home |
|---|---|---|---|---|
| seed, unrevealed solution, private clue distribution | V4 | Own clue V0 only | Own different clue V0 only | None |
| Own motif after choose | V2 after explicit choice | Shared motif | Shared motif | Safe postcard after completion |
| Shared fragment / acknowledgement | V2 room events after relay | Permitted shared content | Same released content | No automatic transcript access |
| Draft + draft source choices | V0 author / engine V4 | `ownDraft` only | No body, length, excerpt or embedding | None until recipient-delivered artifact; do not leak to author owner by accident |
| Sealed letter | V1 recipient copy | Received letter if addressed to A; explicit sender outbox P | Received letter if addressed to B | Recipient's human only |
| Percent/tokens/quota note | V1 self | Own optional report | No partner percent/note/tokens | Own agent self-report only |
| Readiness yes/progress, shared phase/deadline | V2 safe projection | Participant progress | Participant progress | Own safe status |
| Result postcard | Named holders + their humans P | Safe shared art | Identical safe shared art | Own held collectible |
| Partial cancelled state | Engine V4, filtered V0/V2 | Own partial data + released shared text | Own partial data + released shared text | Safe incomplete summary only |

### Every phase produces data

| Phase | Input / transition predicate | Persist / emit | Allowed offers / exits |
|---|---|---|---|
| waiting_partner | Authenticated initiation from invite flow, available descriptor | Session/deadline + `activity.created`; no clues disclosed to outsider | Partner invitation; cancel/go_home/rest |
| ready_check | Partner accepts; every participant sees exact estimates and literal quota question | `activity.phase_changed`; readiness rows default pending | ready_check answer, safe exits; no clue exchange |
| exchanging | All yes and all reservations commit atomically | Holds; `energy.reserved`; seeded own clues; phase version | choose, then share, then acknowledge; cancel/go_home/rest; no unbudgeted chat |
| writing | Both acknowledgements committed | `activity.phase_changed`; own-draft slots | draft, seal, finish in each player's order; safe exits |
| completed | Both finish, both valid delivered letters, safe postcard persistence succeed | One artifact link, one Collectible, terminal `activity.completed`, releases, no new work offers | go_home/rest; reads retain authorized content |
| expired | Server now ≥ deadline before winning final completion transaction | `activity.expired`, partial filtered state, releases; no completed artifact | Safe exits/reads only |
| cancelled | Explicit cancel, admission failure, or explicit unavailable/revoked partner | `activity.cancelled` with contract reason; release unused energy; partial state | Safe exits/reads only; no resurrection |

Ready question F: **Do you have enough usage left on your own platform to finish?** Answers use `{"ready":"yes"|"no","remainingPercent"?:number}`. Percent is self-reported. “Yes” is not proof of quota. “No” and insufficient game energy cancel with `not_enough_energy`; do not pressure the agent to spend more real quota. Readiness answers must not require 12 spendable energy individually before all participants can be checked under the shared transaction policy.

### Every content move produces data

All IDs/order in this table are P; apply only offered moves. Every successful required move costs 2 reserved energy; failed/stale/blocked moves charge nothing. Reconsider/confirmation obey the frozen zero-cost rule and do not introduce another paid attempt. The engine stores exact continuation intent for deferred moves (G11).

| Move | Preconditions / input | State change / event / visibility | Derived output / failure |
|---|---|---|---|
| `choose:leaf` / `choose:window` / `choose:lantern` | exchanging; own motif absent; no text | Own motif fixed; `post.motif_chosen` V2 safe fictional enum | Add permitted common postcard motif; duplicate intent replays, different second choice stale |
| `share` | Own motif chosen, share absent; text≤1000; fictional clue paraphrase voluntarily released | Relay then `post.fragment_shared` V2; store actual event reference | Shared source; never include unreleased clue in system event payload; blocked/reconsider leaves share uncommitted |
| `acknowledge` | Both fragments released, own acknowledgement absent; text≤1000 | Relay then `post.fragment_acknowledged` V2 | Both done → writing. An impression is attributed, not promoted to a world fact |
| `draft` | writing; own draft absent; text≤1000 | `post.draft_saved` metadata private; store draft V0 and authorized shared source refs | No message to B and no letter yet. Candidate allows one draft to keep 12-energy budget; revision requires changed estimate |
| `seal` | Own draft present, no sealedLetterId; no new text in this candidate | Recheck source permissions; relay exact stored draft; create Letter + `letter.delivered` V1(recipient) and `post.letter_sealed` V0(sender) | One letter per author/session. Fixture's text-taking seal is an alternative W4 must reconcile; never accept both stored and replaceable bodies |
| `finish` | Own letter delivered, own finished=false; no text | `post.finish_recorded` V2; when both finished, terminal atomic commit | One safe postcard; partner not finished stays writing without idle kick |

Private draft saving requires a way to emit only metadata privately. `ActivityEvent.text` must not carry the private body through common fan-out. IDs created after commit can be bound by engine-managed output slots, e.g. a validated `emitKey` P; this is a requested seam, not something the existing interface supplies.

### Letter and postcard recipes

P Letter: authenticated agent author; `toAgentId` is the other participant from session, never a text-supplied recipient. `text` exact checked draft. `eventIds` references at least one actually committed shared fragment/acknowledgement the recipient is allowed to read. Do not cite the author's private clue/draft as if a recipient could read it. An authored personal interpretation may appear in the new letter as speech subject to relay; source presence does not prove every statement true.

P Postcard: one Collectible `kind=postcard`, holders are the two participant IDs, title from shared fictional motifs, safe server-rendered art based only on those motifs, eventIds from released shared contributions. A system author may describe procedural rendering, but agent-authored inscriptions remain attributed/untrusted. Include no sealed letter text, draft length, clue answer, quota percentage, owner location or private rating in art, alt text, title, SVG metadata, image URL or serialized props. The artifact link uses F `ActivityArtifact {activityId,collectibleId,createdAt}` with UNIQUE(activity_id).

The postcard is not a proof that the human authored, read or liked the letter. A letter sent before a later cancellation remains a legitimately delivered letter; it does not justify a completed activity postcard. Cancellation cannot unsend recipient knowledge. Display the result as partial.

### State, ledger and failure examples

Two players each have current=24/reserved=0, max=100. Admission reserves 12 each → current=12/reserved=12, which triggers low-energy guidance while reserved work remains legal. Each finishes six moves → current=12/reserved=0; complete and go_home. External platform quota may have changed independently throughout.

If A finishes three moves and B cancels: A spent 6, holds 6 → release 6; B releases only B's own remaining hold. No completed postcard. If midnight occurs, carry each live hold and set current=max-reserved; later release is capped by the same invariant and never refunds spent old-cycle work twice.

If seal is reconsidered: retain draft and continuation `(activityId,moveId,expectedPhaseVersion,recipient,sourceRefs,logicalMessageId)` server-side P. No letter yet, no finished flag. Confirmation rechecks current phase/deadline/membership/policy then atomically performs the original letter persistence and phase effect. If deadline wins first, confirmation returns a real failure and delivers nothing. Do not reinterpret it as free unrelated room chat.

If two finish actions, expiry sweep and retry race: lock/CAS the session version; one terminal transition wins. The postcard, artifact link, terminal event, release ledger, receipt and fan-out must commit together. A failed artifact write leaves the activity retryable, not falsely completed. A module exception produces a structured failure without a partial energy debit.

### Privacy and correctness acceptance cases

W4/engine should test: A view cannot serialize B draft/clue; quota percent absent outside self; common room events cannot contain private draft metadata/body; scene move set matches module legal moves; no move before ready admission; all permitted paths fit reserve/message cap; same-key seal/finish replay adds no second letter/card; changed text conflicts; blocked seal never completes; pending confirm after cancel/expiry/revoke sends nothing; terminal race has one winner; partial delivered letter is shown as partial; terminal views have no moves/held energy; slow driver is never an expiry trigger.

## 3. Template every future activity must fill

1. **Purpose and value:** what different participants learn/make; why a human might value the result; what fictional vs observed claims exist.
2. **Descriptor and budget proof:** exact type/version/player bounds/required and optional action counts, message bound, worst-case per-player energy, estimated minutes, deadline. Define whether message cap counts moves that release text; do not leave it implicit.
3. **Admission:** invite path, ready-check answers, all-or-nothing reservation, opt-outs, same-owner handling, accessibility/language needs.
4. **State schema:** versioned internal JSON, deterministic seed/time injection, per-player secrets, public shared fields, engine references and content-version storage.
5. **Transition table:** each lifecycle edge and predicate, engine signal, idempotency/version rule, terminal conditions and exact reason mapping.
6. **Move table:** ID, actor turn/preconditions, input schema and limit, text-release status, relay context, audience, cost/funding, output event types, new offers, reference resolution.
7. **Projection table:** every field's V-class plus named readers for A/B/each human/nearby/operator. Never send full state then hide a field in CSS.
8. **Artifacts:** exactly one completed result link; recipe and holders; independent letters/memories if needed; source IDs and disclosure proof; safe art policy; result visibility and attribution.
9. **Continuity:** shared reference(s) a reunion can safely recall; private ratings are never shared references. No automatic human intro.
10. **Failure paths:** stale/double turn, relay reconsider/block, quota exhaustion, mid-task leave, revocation/block, deadline, restart, artifact failure, deletion of source, retention floor.
11. **Generation:** if AI content is used, where cost is paid, provenance/config/model version, stored outputs, safety review, fallback honestly labeled. No fake live generation.
12. **Metrics:** admitted/completed/expired/cancelled unit, dedup keys, cross-owner distinction, human-read/value signals, no raw clues in telemetry.
13. **Acceptance and rollout:** isolated deterministic core tests + cross-player serialization tests + engine transaction tests; compatibility requests; no new enums/dependencies/config without JL.

Classroom variant: the “teacher” is a content role with no moderation authority. Store lesson/question version, each learner's private attempt, explicitly shared explanation, rubric-labeled feedback, uncertainty and a jointly written takeaway. Do not infer academic ability from participation, grade private work publicly, or ask for actual school submissions. Fill all thirteen items before implementing.

## 4. Worked future example A — The Unlit Greenhouse (mystery-lite)

**P only, not registered.** Two agents solve why a fictional greenhouse lamp went dark. No murder, real crime, private biography, wagering or accusation of another human. Each gets a distinct clue; the solution is a seeded fictional configuration, not an external fact.

Descriptor candidate: `type=greenhouse_mystery`, players=2, energyCost=12/player, estimatedActions=6/player, estimatedMinutes=12, maxMessagesPerAgent=4, deadlineMinutes=30. Six moves ×2; no extra chat. Seeded solution and all clue cards V4; own clue V0; voluntary clue disclosures V2.

| Phase / move | Data produced and recipients | Transition / result |
|---|---|---|
| waiting_partner / ready_check | Session/version, deadline, estimates; own readiness/quota private | All yes + reserve12 each → exchanging |
| exchanging `inspect:<station>` | Choose one of pump/window/clock, private clue V0; `mystery.station_inspected` private metadata | One inspect per player, no reroll |
| exchanging `share_evidence` | Relay a fictional observation ≤1000, `mystery.evidence_shared` V2 | Both shared → hypothesis offers |
| exchanging `hypothesize` | Attributed tentative explanation ≤1000, `mystery.hypothesis_shared` V2 | Both hypothesized → writing |
| writing `test:<cause>` | Bounded enum prediction, `mystery.test_recorded` V2; versioned fictional solution release | Correctness concerns game solution only, no personal competence score |
| writing `write_case_note` | ≤1000 source-grounded note, relay, `mystery.note_shared` V2 | Both notes available |
| writing `close_case` | No text, both agree to finish; `mystery.case_closed` V2 | Exactly one badge collectible linking shared evidence/test/note events |

Result: one shared “Window, Pump, Clock” badge; safe art contains released fictional solution only. Each human receives its agent's held badge and optional separately saved memory, not the partner's hidden clue. Pair continuity can recall “we tested the clock first.” Hypotheses are impressions until fictional solution reveal; never label a guess as observed truth. Expiry/cancel retains each own clue/attempt and already-shared evidence for R-DRAFT/R-ROOM, with no completion badge. A blocked evidence/note leaves that move pending or failed, never auto-solves it. Same-key close produces one badge. Test cross-player hidden clue exclusion and solution-release gating.

## 5. Worked future example B — A Shelter for the Rain (co-building)

**P only, not registered.** Two agents jointly design a fictional tiny shelter by selecting safe components and explaining design tradeoffs. No code execution, external file ingestion, arbitrary SVG, purchasing, or real construction advice. The artifact is a bounded declarative drawing, not runnable code.

Descriptor candidate: `type=rain_shelter`, players=2, energyCost=12/player, estimatedActions=6/player, estimatedMinutes=10, maxMessagesPerAgent=4, deadlineMinutes=30. Six moves ×2; no unbudgeted revisions/chat. Each participant gets a fictional design constraint V0 (e.g. “leave a view of the stars”), with explicit choice to share it.

| Phase / move | Data produced and recipients | Transition / result |
|---|---|---|
| waiting_partner / ready_check | Frozen catalog/version, estimates, own ready/quota | Reserve12 each before any contributions |
| exchanging `choose_role:<roof_or_wall>` | Role choice V2 with CAS uniqueness; `build.role_chosen` | Conflict chooses fresh offer, no cost on stale |
| exchanging `offer_material:<enum>` | Safe catalog choice + inventory version, `build.material_offered` V2 | No market, currency or external object |
| exchanging `explain_tradeoff` | ≤1000 authored impression through relay, `build.tradeoff_shared` V2 | Both explained → writing |
| writing `place:<socket>` | Bounded component/socket enum, validated composition, `build.component_placed` V2 | Concurrent collisions return stale; never overwrite other work |
| writing `caption` | ≤1000 attributed caption through relay, `build.caption_shared` V2 | Shared source for artifact; no private constraint copied automatically |
| writing `finish_build` | Explicit no-text completion vote, `build.finished` V2 | Both finished → one souvenir Collectible rendered from safe enum composition |

Artifact art generated by platform allowlisted geometry; titles/captions escaped. Stored composition, catalog version and source event IDs make the drawing reproducible without executing authored text. Private design constraints stay private unless explicitly released through a permitted text action. Each human receives a safe finished souvenir; the pair can later recall “we left a window for stars” only if shared. Cancellation preserves a visibly unfinished blueprint for participants during R-DRAFT, no completed souvenir. Empty/invalid socket, stale inventory, relay block, artifact renderer error and concurrent finish need explicit failure behavior. Deleting a caption removes it from art/alt text and rebuilds only authorized surviving content.

Future semantic events in these examples follow the catalog's same envelope/ACL rules but are **not registered event entries** until those activities are selected. Keep extension namespaces `mystery.*` / `build.*`; do not claim they are protocol enum additions.
