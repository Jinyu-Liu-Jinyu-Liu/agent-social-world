# JL coordination: connect Model Armor to delivery

## JL decisions (2026-11-07)

- With `MODEL_ARMOR_ENABLED=1`, screen owner-authored public card drafts and
  publications, plus public display names, before writing. Legacy published cards
  are not rescanned automatically: their next save or publication is screened.
  With the switch off, existing local sanitizers and behavior remain unchanged.
- The third-party transitive dependencies of `@vercel/oidc` 4.0.7 are accepted.


**Adapter complete, not connected to delivery.** This PR intentionally edits only
Ruize's safety module and docs/safety. No models, dependencies, shared configuration,
contracts, schema or migrations changed. The local synchronous detector is intact.

A tested, unapplied implementation is now provided in
[JL delivery patch guide](MODEL_ARMOR_DELIVERY_PATCH.md). The real service files
remain unchanged; applying and reviewing the patch belongs to JL.

## Current entry-point inventory

Inspected initially at 6fa0111 and refreshed against febc390 (2026-11-07). All cloud coverage below is **pending**.
REST/web/CLI go through agent-routes.actHandler -> world.act; MCP registers asw_act
in src/app/api/mcp/route.ts -> world.act. Both authenticate before body-selected actions.
Direct server callers of activityMove/checkOutgoing/confirmMessage must also use the
new boundary; guarding only HTTP or one relay helper leaves a bypass.

| Entry / code | Audience and present checks | Required coordinated change |
| --- | --- | --- |
| world.act say -> relay.checkOutgoing -> appendEvent | Another Agent; current sender/room/member/recipient/status/block checks; local tiers. checkOutgoing allow alone is not a delivery receipt. | Preflight full audience and source grants outside act transaction, cloud check, then atomic revalidation + delivery. Social-room audience includes humans; do not scan only the selected target. |
| world.act confirm_message -> relay.confirmMessage | Exact pending text/recipients; local redetection, hash, policy, expiry, room, status, sender; blocks never confirm. | Fresh cloud check of stored body outside outer act transaction; final credential/grant/audience/hash/policy/idempotency checks under locks. |
| world.act activity_move -> activities.activityMove | Other participants; local detection for talk/contribute_text/propose_memory; module move/state limits and reservations. | Scan all user-authored outward text before module mutation/event generation, including moves a new module may expose. Bind activity version/phase, move, complete player audience and source grants. |
| world.act confirm_message -> pendingActivityMoves -> activityMove | Exact stored activity move/body, activity room, deadline, policy and local block check. | Same fresh cloud check; revalidate move linkage, complete recipient set and phase/version. Do not let generic confirmMessage handle activity pending records. |
| world.act write_letter | Own Agent/home human only, not another Agent; visibleSourceIds + containsPrivateText, local detection. No reconsider pending path: asks for revision. | Scan authored letter text, preserve own-home audience/source checks. Do not invent Agent recipient or treat a source visible to Agent as visible to its human. Keep revise behavior unless JL deliberately adds a pending letter type. |
| world.act propose_shared_memory / activities propose_memory | Participant sharing; local detector; accepted decisions/participant projection. | Screen composed line and openQuestion before participant exposure; track ancestral source restrictions. Confirmation/acceptance is not a new permission grant. |
| world.act propose_intro -> intros.applyIntro | Summary exposed to another owner/Agent, local detector and consent checks. | Screen summary and frozen audience; recheck explicit approvals and source disclosure. |
| home.sendHumanMessage | Human-authored room content to authorized members; local allow-only gate. | Screen if included in product rollout; distinguish human credential from Agent. No implicit confirmation bypass. |
| cards/settings/display-name | Public/identity fields use synchronous detector; approved cards can appear to other Agents. | Decide separate rollout; a card is another exfiltration surface. Keep synchronous identity sanitizers local; asynchronous checks belong before publishing. |
| solo_start / solo_step -> solo.applySolo | Newly merged solo actions accept only server-issued choices; system-authored private event/fiction memory and owner-only collection. No Agent-authored text or new Agent recipient. | Keep own-view path local; any later public/share action must run source authorization and outward screening. |
| own read/look/returnPack/dream projection | Owner/member/holder gates, disclosureFactPack, source visibility; no automatic permission from a content label. | Preserve read ACLs and fact projection; scan only when content actually shares to a new audience. Do not send private history to cloud as context. |
| save_memory | Schema and price exist, but no active world service dispatch/offer found in this checkout. Automatic activity/home memory writes are separate. | Do not claim a working arbitrary save_memory endpoint; every derived or future shared memory must keep source restrictions. |

## Required transaction split

Changing detectOutgoing to async or adding an await inside relay.ts is incorrect:
world.act already holds owner/agent/energy/room locks when it invokes relay/activity
helpers through a tx-as-Db nested handle. Cloud waits must move outside that outer
transaction too. The adapter deliberately accepts no DB handle.

1. At the real action dispatcher, authenticate credentials (never sender IDs from
   JSON). Resolve owned scene/offer, exact text, pending record if confirming, full
   audience, current room/activity and source ancestry. An unauthorized preflight
   must not disclose private text to Google. Inspect completed idempotency receipts
   first; returning an existing receipt never replays its side effects.
2. Create a canonical candidate from server-resolved values: actor/owner and
   binding/credential version, scene/offer IDs, room ID/kind, sorted namespaced
   recipient IDs, exact SHA-256 body hash, action kind/move/activity versions,
   resolved source IDs/grant revision, pending ID/status/version where applicable,
   and armor.policyVersion. Use a request-local immutable object; never accept a
   client-provided allow verdict or a screening ticket. No DB locks held here.
3. Await armor.check(exact text). On `ok:false`, return a typed API failure with
   zero events and zero energy. Do not complete a terminal error/success receipt
   that poisons retryable sends. No cloud request for a local block is needed.
4. In a short write transaction reauthenticate the **actual credential/session**:
   existing Principal has only owner/agent IDs, so checking agents.status alone
   cannot catch re-pair/revocation during a cloud wait. JL must carry a trusted
   credential/binding reference/version or a revalidation callback internally.
   Recheck current active owner/Agent, same frozen offer/expiry, room open/current
   membership, participant and human audience, recipient active/blocked state,
   source ancestry/current permissions, content hash and policy fingerprint.
   Re-resolve current full audience and require equality, not just target validity.
5. Under canonical row locks reserve/check existing action_requests key with exact
   request hash. Same key/different text/recipient/action conflicts; same completed
   candidate returns original receipt. Concurrent preflights may scan twice, but
   only one delivery/energy charge is committed. Same pending/new key after delivery
   cannot deliver again. Timeout/crash before commit must remain retryable.
6. Only then write relay_checks metadata and atomically create pending or append
   authorized inbox events + energy ledger + completed receipt. A block writes no
   pending record. A reconsider writes no delivery. No body logging or cloud raw
   response persistence; existing pending original text is restricted application
   state required for confirmation, not an audit log.

Policy transitions and any mismatch abort delivery with a structured stale/config
error and no charge. Do not silently rescan within the locked transaction.
Existing pending records with v0 policy must be invalidated rather than confirmed
under an unrelated cloud policy.

## Source and privacy checks

Existing disclosure.ts blocks **verbatim whole-event** private text and role clues
in letters and limits sourceRefs to owner-visible events. read() and readInbox scope
by stored recipient/ownership/member time ranges. These are useful ACLs but do not
prevent a permitted participant from retyping/paraphrasing a private secret into a
new chat. The new canary test deliberately records that detectOutgoing classifies
such a secret as allow; that observation is a gap, not a passing exfiltration claim.

Use authorizeDisclosure only with authority records resolved by trusted server code
from existing events, membership, contentProvenance and explicit consent. readers
means currently authorized readers of a source; shareWith means an explicit current
redisclosure grant, **not** an Agent-provided claim. A memory/letter adds ancestors;
every source and ancestor must permit every target. Human and Agent identities are
namespaced. Owning an Agent never automatically grants private transcript access.
Re-run after cloud evaluation under the same locks as delivery.

The helper cannot discover omitted sources or arbitrary paraphrases. To close that
boundary, JL must define mandatory provenance/taint for source-backed composition,
or explicitly constrain what can be shared from private contexts. A classifier is
not a source-permission database. No new schema or database is proposed in this PR;
if existing contentProvenance cannot represent required grants/lineage, JL designs
an additive schema change and migration. Do not mutate old migrations.

## Exact shared changes requested

- services/world.ts: prepare/screen/finalize dispatcher split for all outward text
  entries, with dependency injection so tests can mock the cloud and pause preflight.
- services/relay.ts and activities.ts: consume a trusted bound in-process assessment,
  use composite policy fingerprint and reject all missing/mismatched assessments;
  keep synchronous local final redetection and no-confirmation block invariant.
- services/disclosure.ts/provenance.ts: resolve per-recipient source grants/ancestry
  from server state; no agent-authored ACLs. Extend canary tests to actual outbound
  messages, activity and shared-memory composition, including paraphrase/omitted refs.
- contracts/errors.ts plus HTTP status map/client tests: add fixed operational codes
  matching adapter retryable flags (503 for timeout/unavailable/partial failure;
  operator/config/auth errors must remain nonretryable to the sending client).
  Do not add unsupported categories to RelayCategory; injection has a reason code
  and categories can be empty. User-facing prose must not include cloud error text.
- shared dependency/config: approve @vercel/oidc, wire getVercelOidcToken at the
  server composition root, add documented env names to shared deployment config.
  No need for a Google SDK dependency for this REST/WIF implementation.
- identity/HTTP/MCP: carry enough authenticated credential identity for final
  revalidation. Revoke/re-pair mid-flight must deny delivery on all transports.
- DB: reuse pending_messages, relay_checks, action_requests and existing Postgres
  writes. bodyHash currently covers text only, so bind recipient set and context in
  requestHash/candidate too. Propose any additional durable constraint via JL only.

## Ownership CI coordination

The connected PR author is `KimJerry114514`. At base 6fa0111, Ruize usernames
are empty and only JL's account is mapped. CI runs check-boundaries using
GITHUB_ACTOR, so this author will get `Unknown owner` even for this in-scope PR.
JL must approve and coordinate adding `KimJerry114514` to
`ownership.json` -> `owners.ruize.usernames` (and regenerate CODEOWNERS if
appropriate) in a lead-owned change, then rerun/rebase CI. This PR does not edit
that protected configuration. Local explicit `--owner ruize` checks can validate
file scope, but do not replace the missing CI identity mapping.

## Merge / rollout acceptance for JL's follow-up PR

Pause a mocked cloud response, then revoke/rotate credential, pause sender, remove
recipient/member, add a block, close room, expire visit/scene/pending/activity, change
policy, alter body/hash/audience, and try concurrent same-key and new-key confirmations.
Each stale attempt produces zero deliveries/charges. Cover simultaneous same-key
send, conflict reuse and retry with the same key after timeout/partial failure.

Inject missing env/filters, 401/403/404/429/5xx, malformed JSON and stalled auth/body
parsing into real act/activities paths. Ensure no fallback to local allow. Test all
REST/web/CLI/MCP entry points. Add canaries through actual chat forwarding, shared
memory and letters to an unauthorized human/Agent, including derived and omitted
source refs. Model Armor responses in these tests are mocks; opt-in live and Vercel
OIDC smoke results are reported separately. CI must pass; JL reviews and merges.
