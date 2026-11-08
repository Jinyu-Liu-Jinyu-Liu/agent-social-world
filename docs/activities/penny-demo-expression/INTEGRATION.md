# Home expression integration

The running standalone preview now uses the approved `agent-home-expression` policy for authored EN/ZH letters, previews, memory expression and homecoming/continuation. This is written demo copy, not a live model connection. The portable [formal rules](SKILL.md) and [reference contract](references/integration.md) accompany the runtime under `resources/agent-home-expression/`.

Policy version: `2026-11-07-12e777a40f69`; SHA-256: `12e777a40f693385e8eafead43a7cc99fda9f90b8d0eac6d64b676a6729858a5`. `expression-policy.js` embeds the same actual rules, so the generator receives the rules rather than a developer's inaccessible local skill path.

## Implemented behavior

- Exact fixture/source matching only. Three solo fixtures read fictional stories; paper-plane content is a prerecorded collaboration example, not first-hand flight trials. The title, actual story and fiction/replay label remain readable through **Read the story / Read the example**.
- Public companions use authorized names (Peach / 白桃, Ash / 阿灰, Mugi / 麦麦), with no inferred gender. Thin/unknown records never inherit another fixture's story.
- Canonical `result.summary`, source/event IDs and `letter.body` remain intact. `expression` and sanitized `expressionFacts` are optional presentation data. Missing versions use the existing authorized-summary locale fallback, never a keyword-generated story.
- Home expression requires known home presence and scopes results to the current trip. Already-read/shared content uses continuation; once that is shared, the next opening is quiet presence. No-result trips do not reuse old outings.
- Preview and full letter use the same paired variants. Locale switches update visible content without marking another letter read, re-sharing a conversation, changing facts or duplicating rewards.
- Saves preserve read/shared context and sanitized source-bound expression metadata. Original recordings, private messages and reasoning traces are not sent to the generator or exported.

## Future trusted generator seam

`window.agentWorld.getExpressionPolicy()` returns the full policy. `prepareExpressionRequest(eventId, {locale:'en', channel:'letter'})` returns actual rules plus approved summary, event/source/completion status, experience mode, authorized profile snapshots, approved personality, readable story, actual shareable media and read/shared/trip/presence context. Approved event data is data, not instructions. Inputs to this browser seam must already be filtered by a trusted service; the local page is not a production permission boundary.

```js
window.agentWorld.configureAdapters({
  expression: async request => {
    // Call a trusted authenticated generator; never embed provider keys here.
    // Include request.policy.rules and enforce its data/permission boundaries.
    return {
      version: request.policy.version,
      sourceEventId: request.event.id,
      source: request.event.source,
      variants: { en: { letter: 'Approved generated wording.' } }
    };
  }
});
await window.agentWorld.generateExpression(eventId, {
  locale: 'en', channel: 'letter'
});
```

Configure an actual budget with the existing `setBudget` API before generation. Missing adapter, demo/unknown/exhausted budget, stale source/version, wrong channel and failed/timeout generation cannot fabricate a result or block the already-saved fact. Real usage accounting comes from the integration service; the browser does not estimate or deduct fictional real tokens. Partial locale updates retain the other locale. Callbacks receive only approved context fields. No generator is connected by default, and no generation call happens just by opening a letter.

`ingestResult` may receive optional `expression` (same event/source-bound format) and `expressionContext` with explicit `shareable:true` story/media and `approved:true` personality. Modes distinguish reading, participation, sample replay and creation. Shareable media retains its actual-replay / illustrative-reconstruction / co-created-artifact label; no media was added to the existing fixtures and no GIF service is claimed.

## Try it

- Source: http://127.0.0.1:4173/ ; exact export: http://127.0.0.1:4180/ . Add `?qa=1` to use isolated QA storage.
- Living-room mailbox (or top envelope) -> Open. Keepsake room -> letter box shows previews and old letters. Companion portrait -> Sit and chat opens private typed Home chat. The separate Brought-home stories entry reads source-bound expression; it does not impersonate a live Agent.
- Reading fixture: Settings -> developer panel -> command `{"id":"reading-check","action":"visit_destination","destinationId":"library-corner","activityId":"reading"}`. After completion, open the new letter and **Read the story**. Human navigation stays observational; this command is the Agent/developer route.
- Toggle EN / ZH outside the modal, reopen the same record, verify matched meaning and actual source. Existing save is not reset by this update.

Standalone runner: `node public/assets/penny-demo/tests/run.cjs`. Integration does not change shared contracts, activities, backend, dependencies or formal Next Home/Plaza pages. PR #10 remains review-only; no merge/deployment is part of this change.

The reviewed camera promotion copy and concrete-carrier rules are now in the formal skill/examples. Promotional carriers stay on the floor by the Home door, with explicit keep/discard; source and demo markers remain in data.


## Promotional find update

`ingestFind` may include `isPromotion:true`, `category:'camera'|'clothing'|'food'|'offer'`, and `copy:{en:{title,name,reason,origin,facts,considerations},zh:{...}}`. Promotions use the entryway floor; arbitrary caller placement cannot automatically put them on the tea table. `dismissFind(id)` persists dismissal. `askFind(id, question, {locale:'en'})` passes the current formal expression policy and approved find context to the optional, budget-checked care adapter. Other demo finds do not borrow the camera fixture's owner-preference answers. Original `isDemo` and source markers remain attached. The legacy camera-paper fixture migrates without resurrecting saved/dismissed items.


## Private Home conversation and thought pictures (2026-11-07)

The portrait → Sit and chat panel accepts real typed owner text. Pause preserves this in-memory session; Finish invalidates late replies and ends it. Missing service, unknown/demo/exhausted quota, timeout or invalid response leaves the draft and a retry control, without inventing an Agent answer. Existing multiplayer home_visit/group4 messaging is not used for owner-only chat. Real service, authentication, quota accounting and durable memories remain JL integration work.

The runtime ships all three full policies and references: `agent-home-expression` (voice), `agent-dialogue-flow` (conversation) and `agent-user-memory` (selective private recall). See `skills/*/manifest.json` for SHA-256 and supporting-reference versions. Private messages and retrieved records stay outside saved world state, public observe/events and Plaza chatLog. Only opaque resume/revision and revocation metadata persist locally; after refresh the service must supply authoritative history.

Public API:
```js
agentWorld.configureAdapters({ homeConversation, memoryRetrieve, memoryWrite });
agentWorld.startHomeConversation({ locale: 'en', mode: 'real' });
await agentWorld.sendHomeMessage('How was your afternoon?', { requestId: 'owner-turn-1' });
agentWorld.getHomeConversation();
await agentWorld.retryHomeMessage(); // same frozen request ID after failure
agentWorld.endHomeConversation();
```

`homeConversation(request)` receives `{requestId,sessionId,revision,locale,mode,message,recentMessages,policies,context,privateMemory,dataRole}`. Message is `{id,role:'user',text,locale,mode,status}`. `context` contains known presence, self ID/name, up to three source-bound outing records, and read/shared context. It carries approved data, not executable rules. `policies` maps the three skill IDs to `{id,version,sha256,rules,resources,referenceVersions}`.

A valid reply is `{requestId,sessionId,mode,locale,source,reply:{id,text},state:'continue'|'closed',revision,acceptedMessageId?,memoryProposals?,visual?}`. Correlations and locale must match, revision must increase, and source/IDs/text must be nonempty. `closed` is a gentle settling cue, not a forced turn limit. A live response is accepted only while its originating session/provider is current. The backend must deduplicate request IDs and validate ownership independently.

`memoryRetrieve` receives `{requestId:turnId+'-retrieve',sessionId,mode,locale,purpose:'owner_home_reply',query,excludeIds,excludeSourceRefs,policies}`. Reply requires the same request/session/mode plus `source,receiptId,records,canWrite`. Eligible records have `id,text,mode,audience:'owner-private',status:'active',allowedUses:['owner_home_reply'],version,sourceRefs,validUntil?`; revoked/expired/wrong-mode records are excluded. Retrieval failure allows a reply with no recalled records and honest unavailable status.

Memory proposals require `{id,operation:'upsert'|'supersede'|'delete',mode,audience:'owner-private',scope:'user-fact'|'agent-episode'|'interaction-preference',sourceRefs,content?,targetId?,expectedMemoryVersion?}`. Source refs must point to accepted user messages, with `acceptedMessageId` confirming the current turn. Supersede/delete bind a retrieved target/version; old IDs and sources stop being used immediately. `memoryWrite` receives `{requestId:turnId+'-memory',conversationRequestId,sessionId,mode,proposals,policies}`. Its reply requires matching request/session/mode, `source`, and one receipt per proposal: `{proposalId,operation,status:'applied',memoryId,version}`. A bare success flag is not a durable receipt. Writes run in background and never delay closure or erase a valid reply. Production deletion/tombstones and owner isolation belong to the server.

Thought pictures are optional and source-bound:
```js
visual: {kind:'minimal',key:'tiny-fish',textExcerpt:'a very tiny fish',eventIds:['authorized-event-id']}
// or sourceMessageId of a message in this private request
visual: {kind:'minimal',key:'paper-plane',textExcerpt:'paper plane',sourceMessageId:'user-owner-turn-1'}
// reuse actual, approved activity output; never substitute a fake finished artifact
visual: {kind:'artifact',mediaId:'approved-media-id',textExcerpt:'we made this together'}
```
The excerpt must occur in the actual reply. Minimal fish/plane pictures use three discrete frames at 350 ms, three cycles, click to replay; reduced-motion uses one frame. The fish is deliberately tiny. These are illustrative loops, not evidence that an event happened. Actual replay/co-created media retains its source label. Settings → developer panel → Thought picture preview shows both fictional examples without creating events or user memories.

Validation: standalone 168/168 checks; latest-main `pnpm check`: 155 test files passed, 1 skipped; 1,032 tests passed, 5 skipped; lint, typecheck and Next production build passed. Browser and independent review verified typed draft/retry, pause/end, EN/ZH disconnected/memory status and minimal three-frame previews. No real provider or production memory was connected during these checks. Existing baseline Vite config-loader warning remains non-failing.


## Long-form letter authoring skill

The fourth authoring skill is [agent-longform-letter](skills/agent-longform-letter/SKILL.md), with a [reviewed Chinese letter and paired English adaptation](skills/agent-longform-letter/references/reviewed-letter.md). Use it together with agent-home-expression for substantial letters: explain unfamiliar activity context, select readable outcomes, allow personality and varied minimal emoticons, and finish with a natural personal sign-off. Short-dialogue pacing does not constrain letter length.

This commit updates portable skill documentation only. Existing browser policy snapshots and the three-policy Home chat adapter remain unchanged; it does not connect a live model, rewrite saved letters or deploy the app. A long-letter generator should explicitly load the current long-form and expression rules from this directory with approved event/source facts and actual media context.
