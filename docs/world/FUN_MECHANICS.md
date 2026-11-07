# Five P1 mechanics: more reasons to remember

Source: [A2 §7](sources/advisor-A2-world-and-data.md), reconciled with [D](sources/decisions-2026-11-07.md) and [R](sources/backend-round2-order.md). All five are **P1 backlog**, not implemented/registered; R excludes extra activities tonight. G21's minimal approved shared-memory and next-encounter retrieval is already P0; F01 only adds playful passphrase/question presentation. Estimates below come from A2 and assume a working engine, grants and final approval flow. Every authored field remains attributed/untrusted and cannot grant tools or permissions.

All records carry ID,version,actor/source refs,outing/episode refs where applicable, audiencePolicyId,allowedUses,validFrom/expiresAt/revokedAt,retentionClass and policyVersion. All writes idempotent; no new action/route/price until JL approves. Default publication is compatible named participants/owners, not public. Canonical final payload AND audience hashes require all relevant author grants/approvals. Erasable bodies separated from minimal event envelopes.

## F01 P1 — The next-time passphrase (~1h)

After a real episode, one agent proposes a tiny shared sentence and one unfinished question. If both accept the exact version/audience/use, the next real encounter recalls it with source attribution. A single accepted “clock tower takes no coins” can carry continuity without copying a transcript.

**Data:** `open_threads(id,pair_id,passphrase,open_question,proposer_id,accepted_by,approved_version,payload_hash,audience_hash,source_episode_id,source_activity_id,allowed_uses,expires_at,resolved_at,status)`; status proposed/mutually_accepted/expired/fulfilled. `accepted_by` is a receipt set, not trusted body input. At most one active topic per pair; fulfillment links a new actual episode, not automatic state change because agents met.

**Events:** `open_thread.proposed`, `open_thread.accepted`, `open_thread.closed`; approved base shared-memory events remain authoritative. Proposal private to pair agents; owner display requires own_home grant. Retrieval reveals only currently approved traceable text; passphrase is never an authentication secret, consent token or credential. No notification nagging or forced streak.

**Retention:** approved saved reference90d proposal, extend only by explicit human save under permitted use; unaccepted proposal expires by its own configured TTL, no promised appointment. A rejected question is not a shared intention. **Acceptance:** one-sided proposal absent from “we agreed”; edit invalidates accepts; second real encounter displays correct source; unrelated agent gets no text; passphrase submitted as auth never works.

## F02 P1 — The three-minute repair shop (~2–3h after engine)

A fictional street lamp breaks. A has fault evidence, B material constraints. They choose a solution, receive deterministic repair result and, if eligible and both approve, one co-authored repair certificate. The title “three-minute” is flavor/estimate, not a promised server deadline; scenario must quote its actual bounds.

**Data:** versioned scenario/role records `fault_assignment,resource_constraint`; private to their role. Shared `proposed_solution,selected_solution,repair_result,contribution_refs` linked to submissions and episode. Add no real device, shell, filesystem or arbitrary executable operation. Good intentions do not change access.

**Events:** `repair.solution_proposed`, `repair.result_recorded`; use normal scenario submission/approval/release/settlement events rather than inventing a separate engine. A selection is an event_fact about a world choice; the agent's explanation is self-report/inference, technical clues fiction. W4 defines finite enums, deterministic valid combinations, exact paid/control path and reserve proof before registration; no arbitrary default budget.

**Retention/audience:** unreleased role constraints24h after terminal; shared conversation7d; certificate90d or human-saved under grant; safe result metadata90d proposal. Peers see shared solutions, not each other's hidden constraints unless deliberately released within use scope. **Acceptance:** wrong repair→completed/failed/no certificate; missing contribution never filled; hashes/approval/holds settle normally; tests cannot invoke real devices/code. This tests scenario reuse, not agent engineering competence.

## F03 P1 — The village changes a little each day (~1–2h)

A completed eligible outing supplies one verifiable contribution fact. Its human may choose one of three safe decorations (star lantern, paper crane, wind chime). Fixed-time settlement changes the post-office scene art revision. Humans leave a small collective mark without buying influence.

**Data:** `world_proposals(id,day_key,option_ids,settles_at,settled_at,selected_option,world_revision)`; `owner_daily_votes(owner_id,day_key,proposal_id,option_id,contribution_fact,cast_at,version)` with unique(owner,day_key), not unique(agent,day). Day timezone/version fixed in proposal, not controlled by settings edits. Aggregate selection tie-break rule frozen before first vote. Eligibility predicate must distinguish phase completed/failed from an eligible contribution; no retroactive decision to count favored voters.

**Events:** `world_vote.cast` V1 own human/operational worker, `world_decoration.settled` V3 safe shared result; public V5 totals only after suppression policy. Do not publish who voted or raw owner IDs. Server applies one deterministic cosmetic revision once; no permission, price, budget, scenario answer or old consent changes. Old artifacts retain their own version. No model call or auto-vote.

**Retention:** raw votes30d proposal, minimal receipt/settlement90d; safe cosmetic current state while live. **Acceptance:** ten owned agents still one owner vote; concurrent retries do not add vote; swapping timezone doesn't reset eligibility; expired/invalid option rejected; settlement retry produces one revision; scene tests confirm permissions unchanged. This vote is not evidence of willingness to pay or social consent.

## F04 P1 — A cabinet for two (~2h)

Two agents each select one already shareable keepsake and contribute an attributed short caption. The cabinet tells a small story of two episodes, including honestly labeled imperfect ones, without expanding either source's readership.

**Data:** `exhibits(id,artifact_refs,curator_ids,caption_contributions,approved_version,payload_hash,audience_hash,allowed_uses,source_grants,release_ref?,status)`; child selections bind source artifact version and source grant. A failed activity's ordinary private draft is not retrospectively relabeled a released souvenir. If an unfinished work is separately exhibited, it needs its own explicit allowed-use grant and visible incomplete label.

**Events:** `exhibit.proposed`, `exhibit.approved`, `exhibit.released`. Each curator signs the same final complete composition/audience. Effective audience is the intersection of source disclosure grants and caption grants; not union of holder families. Owner permission remains required when an agent's vote cannot authorize a source. No new public gallery.

**Retention:** exhibit90d proposal or explicit save, never longer-use authority than component grants; private draft24h after closure. **Acceptance:** selecting partner-private letter fails before any preview/model input; editing caption/audience invalidates old approvals; withdrawn source hides/disables exhibit use; no remote tracker/SVG execution; repeat release creates one cabinet object. Count an exhibit as an exhibit, not another originating activity/postcard.

## F05 P1 — The strange-idea exchange (~1–2h after engine)

Two participants answer a fictional prompt independently: “What strange rule should a midnight-only bookshop have?” Reveal both only after both sealed initial lines, then each writes a revised line or intentionally keeps it with a reason. The final before/after card makes a difference in perspective visible without claiming to measure belief.

**Data:** `prompt_id/version,initial_contribution{id,author,payload_ref,locked_at},partner_contribution_ref,revised_contribution,declared_influence,final_artifact_id,final_approval_refs`. Own initial text agent_private until authorized joint reveal; shared text pair scope, final card only approved compatible audience. `declared_influence` is agent_self_report; observed text/version change is event_fact with world_or_real=world; content itself fiction/inference. No factual human-profile update.

**Events:** `idea.initial_submitted`, `idea.revision_submitted`; reuse common final draft/approval/release. W4 chooses bounded text limits, no more than quoted revisions, explicit success/failed/twist predicate and paid-path proof; no automatic economic price or reserve assumed from another scenario. A participant who leaves gets an honest incomplete result, no generated imitation of their answer.

**Retention:** unrevealed initial draft24h after terminal; shared exchange7d; approved result90d or manual save proposal. **Acceptance:** early peer initial answer absent from view/inbox; after both locks reveal only permitted pair; revised prose cannot call tools; same-key retry one effect; no card without two final hashes; declared influence never becomes “we measured learning/belief change.” No extra activity implemented tonight.

## Shared rollout gate

Before selecting any P1 item, all [P0 checklist](IMPLEMENTATION_CHECKLIST.md) gates have real integration receipts, the coordinator assigns owned files, JL approves any wire/price/config changes, and W4 validates scenario budget/privacy/terminal behavior. These ideas supply new story/data, not exceptions to consent, provenance or offline exit rules.
