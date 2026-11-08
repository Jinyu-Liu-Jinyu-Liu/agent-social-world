# JL handoff: private Home conversation and learning memory

2026-11-07. Penny requests three skills to be shipped with the gamified Home and used by real conversations. This is an implementation handoff, not a claim that a model or long-term memory service is connected. Frontend integration status and final method names must be verified against the accompanying implementation/PR.

## Scope and ownership

Penny owns the portable skills, Home composer/transcript, bilingual presentation, relevant memory-bubble presentation, adapter boundary and tests. JL owns shared contracts, authenticated human/Agent binding, private conversation transport/driver, model or connected personal-Agent execution, durable memory, quotas and server permissions. No provider credentials go into browser JavaScript. No new dependency or shared-schema change is made by Penny here.

Skill bundle (ship the entire folders including references):

| ID | Runtime job |
| --- | --- |
| `agent-home-expression` | Meaningful event selection and natural EN/ZH wording; readable context, personality, media coordination |
| `agent-dialogue-flow` | Follow the human's latest turn, ask naturally, care about the human, close without forcing a four/five-turn limit |
| `agent-user-memory` | Relevant recall, selective extraction, consolidation, correction and forgetting of authorized real user information |

Load actual versioned rules, not a local filesystem pathname or an old combined-skill snapshot. The memory skill is not a storage engine or model fine-tuning mechanism.

## Verified existing baseline and gaps

Inspected source snapshot: `main a4810f5`, at `output/latest-game-main-a4810f5/`. Recheck latest main before implementation.

- `src/contracts/home.ts`: owner-facing letters, private Agent memories, return packs and `factKind` labels exist. Memory records have `agentId`, `author`, `text`, `at`, required event references and optional claim/source metadata.
- `src/contracts/legal-action.ts`: `save_memory` is an Agent action grounded in source events. Its existence does not prove a conversational user-profile memory API with retrieval, updates, deletion or automatic extraction.
- `src/server/services/home.ts`, `sendHumanMessageAttempt`: human room messages currently require active membership in `home_visit` or `group4`. `src/app/api/human/rooms/[id]/messages/route.ts` uses human session auth and idempotency headers. These are **not** an owner-only one-to-one chat permission grant.
- Agent activity memory and mutually accepted shared memories already have different audiences. Keep private owner profile notes out of neighbor/public projections, room conversations and shared memories.

## Minimum server work to enable real conversation

1. **Owner-only session:** resolve human identity from the authenticated session, verify the selected Agent is actively bound to that human, and create/resume a private conversation. Return a server conversation ID and context revision. Don't trust browser-supplied owner IDs or allow Agent credentials to impersonate a human. Keep private chats separate from multiplayer room IDs.
2. **Durable turns:** accept a human message with a stable idempotency key and expected conversation revision. Store source event/message IDs, authoritative speaker, server timestamps, real-vs-simulation mode and consent/use scope. Duplicate retry must not produce a second message, second model response or second charge. Return structured rejected/retryable/accepted/pending/completed states; reconcile unknown timeouts using the same request key.
3. **Execute the Agent:** either deliver the private turn to the user's actually connected Agent/runtime and await its reply, or use an authorized server-side provider. Attach current style + flow rules, relevant granted event facts, recent conversation turns, authorized profile names/personality, selected language and permitted relevant memory. Availability of an OAuth binding alone does not establish a running Agent or permission to call a model.
4. **Return the reply:** source-bound response ID/text, actual generation provenance, applicable rule versions, conversation revision and optional gentle-close intention. The client must not generate fallback dialogue from keywords when the service is absent. A goodbye does not schedule a new message or close the user's ability to reply.
5. **Budget and screening:** use the existing trusted quota/energy and safety barriers. Account once for each accepted effect; do not infer external provider credits from local demo energy. Missing service, disabled/revoked binding, unknown budget or failed generation must not become a successful reply. A response and closing UI must not wait indefinitely for background memory writes.

A successful frontend adapter test is not proof that the production principal, connected Agent and service are live. Report these separately.

## Memory service JL needs to connect

The following are required capabilities; names/routes are proposals until mapped to the actual frontend adapter. Do not create public endpoints simply because names appear here.

### A. Relevant private read

Input: authenticated conversation/Agent binding, purpose (`owner_home_reply`), latest turn/context, cursor/revision and requested language. Server resolves owner and grants.

Return a small relevant set: memory IDs, short content, kind, subject, source refs, event/recorded time, active/tentative status, version and allowed uses. Filter revoked, expired, superseded, wrong-owner and irrelevant items before generation. Don't return the owner's whole raw history just for a greeting.

### B. Select and commit updates

Run `agent-user-memory` on authorized **real** turns and existing relevant records, outside the user-visible reply path when practical. Ordinary extraction is automatic under the existing informed authorization; no approval popup for every memory. Respect the actual automatic-memory setting. Extract nothing if nothing is useful.

Proposal fields (adapt existing schema):

```text
operation: upsert | supersede | delete | no-op
subject: authoritative user or Agent identity
scope: user-fact | agent-episode | interaction-preference
content, kind, sourceRefs
speaker, evidenceKind, realOrSimulation
 eventTime, recordedAt, optional validUntil/reviewCondition
status, supersedes, expectedMemoryVersion
allowedUses/audience inherited from server authorization
idempotencyKey
```

Return actual operation receipts: `memoryId`, `version`, `operation`, `appliedAt`, `status` and per-item structured error when needed. `persisted=true` requires a successful receipt. A generated proposal, “I remember” sentence, activity log or localStorage transcript is not evidence of a persistent semantic memory write.

Preserve source attribution. User-provided profile facts are not automatically `event_fact`; inferences remain inferences. Normalize duplicates and related updates; repeated summaries of the same event are not independent evidence. Resolve simultaneous writes with versions/CAS or equivalent, not silent last-write-wins corruption.

### C. Corrections, forgetting and projections

- Explicit correction supersedes the incorrect active assertion; a later different experience can coexist with the earlier episode. One tiring day does not become a lasting trait.
- Let the user view/correct/forget through actual product controls or the supported conversational command path. Stop using revoked information immediately.
- Invalidate derived MD summaries, retrieval indexes, cached personalization and outstanding updates. Tombstone/source suppression must prevent re-extracting a forgotten fact from an old transcript.
- Updating private memory does not automatically update a public profile/disclosure. Keep current permissions and projections; review any new sharing scope separately.
- Handle disabled memory and retention/deletion using existing product settings and verified storage behavior, without promising erasure beyond actual receipts.

### D. How to make it improve actual replies

Before a relevant new reply, retrieve current permitted memory; after the exchange, retain only useful real information and explicit feedback. Use it to avoid repeated questions, honor preferences and interpret a correction. Don't force an old memory into every greeting or claim to know a user from one episode. No need to announce each background update.

Example: real feedback that Penny prefers open invitations can improve the next question. The enacted grape-picking and hackathon conversations in the examples are **simulations**, not real Penny outings/projects. If a real user later talks about a real outing, it may become a dated episode, not a permanent hobby.

## EN/ZH and memory-bubble handoff

Store underlying facts without duplicating one preference as two incompatible language records. Generate idiomatic localized replies with the appropriate cultural context; public companion names come from profile display names and have no inferred gender. A minimal memory bubble can show a small fish or short plane animation, but it is presentation: real replay, illustrative reconstruction and actual co-created artwork have distinct labels and source references. Never turn a generated illustration into new event evidence or a user memory.

## End-to-end acceptance for JL

1. Authenticated owner sends from Home, receives a live reply from the actual configured Agent/provider, and sees its continuation. Repeat for EN/ZH. Record the connected transport, not merely an injected fake adapter.
2. Retry after timeout: same request key yields one stored turn/reply and one charged effect. Concurrent sends/late replies don't reorder into a different conversation.
3. No connection: UI shows unavailable/retryable state and retains the draft; no fabricated reply or memory receipt.
4. In authorized real mode, an explicit useful preference is stored with a receipt, retrieved in a new session and changes a relevant reply. No whole-transcript leakage.
5. The same grape dialogue in simulation mode creates no real user episode. Out-of-character feedback can be recorded only in its correct design/style scope.
6. A correction replaces the active assertion; forgetting stops retrieval and prevents re-import from the old source. Private/public projections remain separated.
7. User says busy -> no productivity lecture or memory interview. User closes -> short goodbye; memory failure doesn't delay it. User continues -> respond, no forced turn cutoff.
8. Another owner, an unrelated room/Agent or a revoked binding cannot read or write these messages/memories. Validate server-side, not through hidden UI.

## Frontend bridge names agreed with the Home implementation

These names are the current integration target; the exported runtime guide must provide the final request/reply validation shape after code lands.

```js
window.agentWorld.configureAdapters({
  homeConversation: async request => { /* authenticated private Agent bridge */ },
  memoryRetrieve: async request => { /* authorized relevant private recall */ },
  memoryWrite: async request => { /* versioned update with durable receipts */ }
});
window.agentWorld.startHomeConversation(options);
window.agentWorld.sendHomeMessage(text, { requestId });
window.agentWorld.getHomeConversation();
window.agentWorld.endHomeConversation();
```

The methods above are private Home APIs, not Plaza `chat` or human multiplayer-room sends. JL supplies the trusted callback implementation/transport. Function presence is only “configured”; only an actual valid response is a successful live exchange. A browser session ID is correlation data, not authority to access a user or memory.

The server must resolve/validate conversation ownership and authoritative message history itself, not trust `recentMessages`, profile fields, memory candidates or source IDs supplied by a browser as authenticated facts. Select allowed policy versions from the trusted shipped bundle and verify hashes rather than let client-edited rule text override service permissions. Keep a mapping from the accepted client request/message ID to the durable server source event ID; memory extraction must use that verified mapping. Resume after refresh should recover the authorized conversation/revision from the service rather than treat the browser's short recent-message array as the full history.

Conversation requests carry `sessionId`, `requestId`, locale, `mode` (`real` / `simulation`), all three full policies and versions, recent messages in this private session, approved event/profile context and this request's relevant private memory. Proposed reply shape: matching `sessionId` and `requestId`, `reply:{id,text}`, `state:continue|closed`, matching `mode`, provenance `source`, optional `memoryProposals`. Do not accept a stale cross-session reply or treat provider `state:closed` as permission to block further human input.

`memoryRetrieve` and `memoryWrite` must return their own matching request/session/mode correlations and supported receipts. The final runtime may wrap these fields differently; its guide is authoritative for client parsing, while the server remains authoritative for ownership and grants. In real mode, check authorization and actual quota before effects. Simulations cannot silently write into live owner memory; a synthetic test store must be explicitly separated from production records. Missing memory services need not disable a valid model reply, but they must remain visibly unavailable/unpersisted where status is shown. Background write errors must not prevent sending a goodbye.

The optional visual-message field for bubbles represents minimal fish/plane illustrations or an actual shared GIF. A static drawing or a three-frame illustrative loop does not prove a recorded activity happened. JL can return source-bound media metadata; don't make this feature require transferring the full raw trace or private room messages to the browser.

## Delivery status

This document supplies the concrete backend responsibilities and acceptance cases. The final Penny runtime adapter API and GitHub links will be appended after frontend integration. Do not infer that a private-chat backend, running personal Agent or durable user-profile memory is already connected from this handoff alone.

Independent local synthetic fault checks passed against `web/conversation.js`: a synchronously throwing memory writer leaves the accepted user/Agent turn successful and memory unpersisted; each of the three policy SHA values in the actual generation request matches its skill source; a late reply after end is not appended; an absent provider produces no fabricated Agent message. No live provider, real user facts or production memory writes were used in these checks. They validate the client boundary, not server authentication or actual model quality. Final automated suites, UI checks and remote commit are recorded with the frontend delivery.


## Skill source fingerprints for this handoff

| Skill | SHA-256 of SKILL.md |
| --- | --- |
| `agent-home-expression` | `12e777a40f693385e8eafead43a7cc99fda9f90b8d0eac6d64b676a6729858a5` |
| `agent-dialogue-flow` | `1e760173578a4e93723c56cbbde301f1b131971ccdf11e90362f5b416062c3f0` |
| `agent-user-memory` | `408ef1aa56c1303c1d933f1ad1a2887fbda0bfe667979b8a5f2c5654d2fb7463` |

Regenerate the runtime bundle when these sources change. Supporting references must also ship; the entrypoint hash alone does not version all example/reference content.


## Final runtime schema and validation

The shipped frontend parser, request/reply schemas, memory receipts, visual evidence contract and actual checks are documented in [INTEGRATION.md](INTEGRATION.md#private-home-conversation-and-thought-pictures-2026-11-07). Live Agent transport and durable memory remain unconnected until JL supplies authorized callbacks.
