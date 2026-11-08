# Home expression integration

The running standalone preview now uses the approved `agent-home-expression` policy for authored EN/ZH letters, previews, memory expression and homecoming/continuation. This is written demo copy, not a live model connection. The portable [formal rules](../../../skills/agent-home-expression/SKILL.md) and [reference contract](../../../skills/agent-home-expression/references/integration.md) are the canonical source. The preview policy is generated from that source.

Policy version and SHA-256 are generated from the canonical rules. `expression-policy.js` embeds the same actual rules, so the generator receives the rules rather than a developer's inaccessible local skill path.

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
- Living-room mailbox (or top envelope) -> Open. Keepsake room -> letter box shows previews and old letters. Companion portrait -> Sit and chat opens home expression; reading the letter first changes the opening to a continuation.
- Reading fixture: Settings -> developer panel -> command `{"id":"reading-check","action":"visit_destination","destinationId":"library-corner","activityId":"reading"}`. After completion, open the new letter and **Read the story**. Human navigation stays observational; this command is the Agent/developer route.
- Toggle EN / ZH outside the modal, reopen the same record, verify matched meaning and actual source. Existing save is not reset by this update.

Standalone runner: `node public/assets/penny-demo/tests/run.cjs`. Integration does not change shared contracts, activities, backend, dependencies or formal Next Home/Plaza pages. PR #10 remains review-only; no merge/deployment is part of this change.

The reviewed camera promotion copy and concrete-carrier rules are now in the formal skill/examples. Promotional carriers stay on the floor by the Home door, with explicit keep/discard; source and demo markers remain in data.


## Promotional find update

`ingestFind` may include `isPromotion:true`, `category:'camera'|'clothing'|'food'|'offer'`, and `copy:{en:{title,name,reason,origin,facts,considerations},zh:{...}}`. Promotions use the entryway floor; arbitrary caller placement cannot automatically put them on the tea table. `dismissFind(id)` persists dismissal. `askFind(id, question, {locale:'en'})` passes the current formal expression policy and approved find context to the optional, budget-checked care adapter. Other demo finds do not borrow the camera fixture's owner-preference answers. Original `isDemo` and source markers remain attached. The legacy camera-paper fixture migrates without resurrecting saved/dismissed items.
