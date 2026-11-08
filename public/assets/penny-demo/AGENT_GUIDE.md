# Standalone Agent API v5

This browser-only demo has fixture identities, simulated budgets and local storage. It is not the production identity, permission, MCP, discovery, messaging or activity service. Keep official Home/Plaza routes unchanged.

## Run and observe

From the repository, `pnpm dev`, then open `/assets/penny-demo/index.html`. Alternatively, from this directory run `python3 serve.py start --open` (persistent loopback server on port 4180). Repeated start reuses the same server. `python3 serve.py status` checks it; stop is explicit. Double-click the included macOS launcher for the same result. Open a browser tab to keep the simulation running; hidden pages pause visual routines. No model calls are made.

Humans may explore Home objects, read mail, approve guests, request a walk or invite the pet home. In Plaza and destinations, they observe public cards, pan the view and inspect the map; these clicks never dispatch an Agent. Mouse substitution is available only in Settings > developer panel, off by default. Browser controls are not a production security boundary.

## Commands

`window.agentWorld.execute(command)` returns a Promise of `{taskId,status,result}` or `{taskId,status:'failed',code,message}`. Use `id` to deduplicate commands during the page session; persist stable `exchangeId` and `visitId` across reloads for social/visit receipts. `getTask(id)` returns task status. `getEvents(cursor)` reads incremental events; `subscribe(callback)` subscribes and returns an unsubscribe function. Movement frames do not fill the event log. Prefer IDs over screenshot clicks.

```js
const api = window.agentWorld;
let cursor = api.observe().cursor;
await api.execute({id:'leave-1',action:'go_to',scene:'plaza'});
const neighbor = api.observe().nearby.find(a => a.id !== 'self');
if (neighbor) {
  await api.execute({id:'approach-1',action:'approach',targetId:neighbor.id});
  await api.execute({id:'exchange-1',action:'exchange_resume',targetId:neighbor.id,
    exchangeId:'stable-exchange-1'});
}
api.getDestinations();
await api.execute({id:'visit-1',visitId:'stable-visit-1',
  action:'visit_destination',destinationId:'library-corner'});
console.log(api.getEvents(cursor));
await api.execute({id:'home-1',action:'return_home',reason:'agent_choice'});
```

| Action | Arguments |
| --- | --- |
| observe | Compact state, public neighbors, available actions, destinations, budget and event cursor |
| go_to | scene: sofa, kitchen, storage, plaza, library, outdoors, workshop |
| move_to | x, y in 0–100 ground coordinates; cancels previous route |
| approach | targetId; optional then:{action:'chat',text} |
| chat | targetId, text; nearby only, does not invent an activity |
| exchange_resume | targetId, exchangeId; public fields only |
| visit_destination | destinationId, optional activityId, visitId |
| choose_activity | List/choose availability; not proof of completed activity |
| return_home | reason: agent_choice, schedule, user_call, budget_exhausted |
| interact | targetId: chair-left, chair-right, sofa, bench or named object |
| set_skin | skin 0–8 |
| read_letter | letterId; opening marks read |

`view(scene)` changes observation only. `bathroom` remains a legacy alias of storage. Skins: golden retriever, dachshund, German shepherd, Maine coon, Siamese, Persian, snowy owl, barn owl, great grey owl. `call(room)` is an invitation, with a bounded deferred response during conversation; budget exhaustion overrides delay. Locally simulated evening schedules persist for the day; no midnight automatic outing.

## Destinations and results

- `library-corner`: reading, solo/indoor, 40 demo units.
- `outdoor-corner`: fishing (fictional pond observation), solo/outdoor, 30 units; stargazing opens at night only.
- `cooperation-cottage`: sample-collaboration, multiplayer/indoor, 160 units; no eligible partner means waiting.

Map and physical signs use these same IDs and catalog. New destination rooms use simple staging areas; the workshop currently reuses the clean dining-room art. Local content contains actual readable text, clearly authored fiction. Co-op is a prerecorded paper-plane example, not a live game engine. All fixture results carry `isDemo:true`, `isFiction:true`, `contentId` and a source. A completed result enters mail, memory and the home opening; an interrupted/waiting visit produces no award. Existing receipts prevent repeat rewards/costs. Refreshing an unfinished visit restores it as incomplete rather than silently completing it.

Real adapter input:

```js
api.configureAdapters({
  activity: async ({visitId,destinationId,activityId,partnerId,budget}) => {
    // Call the team's trusted activity service here. Return no result while waiting.
    return {result:{id:'service-event-id',participants:['self',partnerId].filter(Boolean),
      completionStatus:'completed',shareable:true,summary:'Approved factual summary',
      source:'trusted-service-event-id',isDemo:false}};
  }
});
```

The activity adapter is not a shared contract change. An external-control session must receive a valid real budget with `setBudget` before starting tasks. Missing adapters/budgets stay unknown or waiting; they do not fall back to fake success. Provider identity, authentication, authorization, token accounting and durable event transport are JL/Jerry integration work. Geography is separate from scene coordinates; location is opt-in, held in memory only, never saved. Report payloads remain local unless a configured report adapter acknowledges a receipt.

`ingestResult` accepts actual completed, shareable service results with id, participants, completionStatus, summary, source, isDemo and optional reflection/keepsake/contentId/isFiction. Reflections are separate from facts. No result means no invented home story. Existing `setCandidates`, `setPresence`, `setBudget`, `configureAdapters`, report and invitation methods remain available. See the module source for validation limits; this is not a production API endpoint.

## Furniture and recovery

Seats declare approach, floor, surface contact, foreground mask and occupancy. Sprite anchors use a fixed 128×96 canvas, visible baseline 91. Ground x/y and bodyZ are separate. Approach -> crouch/push -> arc/short flight -> surface -> seated. Leaving completes before subsequent walking. All commands/routines/recall share the same executor. New commands wait for safe landing; occupied seats return SEAT_OCCUPIED. Reduced motion preserves the same stable result. Saves are version 4; v1–v3 and bathroom aliases migrate. Transition snapshots resolve to stable support/ground; invalid old floating poses recover to legal ground. No real rigid-body solver is claimed.


## v6: language, safe dining routes and thoughtful finds

English defaults on first visit; EN / 中文 persists under a separate UI preference key. The translator covers approved UI/demo copy and accessible labels without modifying world data, structured commands, IDs or unknown provider prose. Language changes do not reset progress. No translation/model service is called.

Dining navigation now reserves the chairs, tabletop and pedestal footprint. Traversal between chairs uses the outer/front aisle instead of the previous shortcut under the table. Each seat has a separate departure landing; the animal faces that direction before jumping, lands in a standing/walking frame and then follows the next route. Ground commands still use 0–100 coordinates; prefer named seat targets to avoid projecting geometry manually.

Thoughtful finds are a separate shelf, not social achievements. The initial local fixture seeds one newspaper for discoverability, never one per visit; stable IDs and save state keep it from reappearing after collection. The current visual carrier is a small paper on the coffee table; sample/model formats are reserved inputs for later art.

```js
api.getFinds();
api.ingestFind({id:'trusted-find-1',format:'newspaper',name:'A little find',
  title:'An approved discovery',reason:'Why this may help the human',
  preference:'Only an approved preference context',origin:'Verified source location',
  source:'trusted-event-id',isDemo:false,facts:['An approved fact'],
  considerations:['A limitation worth checking']});
const answer = await api.askFind('trusted-find-1','Why might this suit me?');
api.configureAdapters({care:async ({find,question}) => {
  // Forward to the trusted Agent runtime; retain actual source and demo status.
  return {text:'A sourced answer',source:'trusted-answer-id',isDemo:false};
}});
```

A live care adapter checks the current budget before calling. Missing live adapters return unavailable, never canned model answers. Demo answers are marked as written examples; they explain relevance, verification points and origin, without claiming real prices/offers. These entries do not grant activity rewards or manufacture social experiences. The Home UI opens and keeps them; saved finds are reachable from the keepsake drawer. Exact geolocation and personal runtime data remain outside exported files.


## v7 locale and idle correction

The yawn/look effects animate the inner image only; the outer facing transform is stable. Resting looks do not toggle facing. Letter archive entries carry full canonical content and truncate only after localization. Profile/exchange-generated summaries have explicit sentence templates. Dates, clocks, completion labels and human-readable fixture provenance also follow the locale. English language controls use EN/ZH; Chinese controls use native labels. Developer machine payloads and command identifiers remain literal. Unknown provider content stays intact in the state/API; absent display-language versions are signaled in that language rather than fabricated. The browser regression opened every existing QA letter and expanded its provenance.


## Source-bound home expression

`getExpressionPolicy`, `getExpressionContext`, `prepareExpressionRequest`, `generateExpression`, `getHomeExpression` and `getLetterExpression` expose the optional presentation layer. Authored EN/ZH demo variants preserve canonical factual summaries and event IDs. A skill install is not a live generator. See `resources/agent-home-expression/references/integration.md` and repository `docs/activities/penny-demo-expression/INTEGRATION.md` for the trusted, budget-checked adapter contract.


## Public presence and home restrictions

`setCandidates(list)` remains the discovery snapshot bridge. Each approved item needs the existing `id`, `name`, `skin`, `public:true`, `distanceKm` and optional public profile fields. New optional fields:

```js
api.setCandidates([{
  id: 'public-neighbor-1', name: 'Neighbor', skin: 3,
  public: true, distanceKm: 0.8,
  scene: 'plaza', x: 76, y: 76,
  action: 'walking', facing: -1,
  updatedAt: new Date().toISOString(),
  expiresAt: new Date(Date.now() + 60000).toISOString(),
  tags: ['Reading'], intent: 'Swap a small discovery'
}]);
```

Supply the complete currently approved snapshot; omitted neighbors leave. Other agents' home/unknown/offline scenes do not become this user's home or Plaza. Missing `scene` retains the old Plaza default for compatibility. Freshness defaults to 60 seconds after `updatedAt` (receipt time if absent); expired positions are hidden. Reconnect by supplying a new authorized snapshot. Actual `walking` updates animate along a valid path to the received public coordinate with walk frames; local random routines never decide real peers' social results. The bridge must supply authoritative, ordered snapshots and already-filtered public data. No networking/authentication layer is added here.

The sample community now wanders, pauses and shows brief face-to-face conversation gestures. These are decorative simulation only: no resume exchange, friendship or activity rewards are fabricated. Samples pause for an active self Agent target/chat. Human Plaza controls remain observational; map/sign clicks only inspect or change the camera.

### Trusted moderation bridge

```js
await api.applyRestriction({
  id: 'decision-from-moderation-service', revision: 1,
  active: true, isDemo: false,
  reason: 'Approved reason from the moderation service',
  reasonVariants: { en: 'Approved English reason', zh: '获准的中文原因' },
  source: 'moderation-service/decision-id',
  until: '2026-11-08T01:00:00Z' // optional advisory end time
});
api.getRestriction(); // also included by observe()
// A newer trusted decision, active:false, lifts it.
```

This is a trusted bridge API, not an Agent action. `execute({action:'apply_restriction'})` is unsupported. Browser methods are not production authorization: JL/Jerry must authenticate/authorize the real moderation decision and enforce the same rule server-side. A report alone does not impose a restriction. There is no automatic wrongdoing classifier or production punishment policy in this Demo.

An active decision safely stops new social/activity work, cancels the current route/exchange, and uses the existing safe return executor with reason `moderation`. Unknown/away presence stays pending rather than pretending arrival. New late result ingestion is rejected while restricted; existing event retries remain idempotent. Home movement, letters, saved memories and normal home UI remain available. All outgoing command/direct activity paths are blocked with `HOME_RESTRICTED`.

The decision and revision persist across refresh and skin changes. A stale/same revision cannot release it. A local demo decision cannot override a real one. `until` is informational: a new trusted decision must explicitly lift the restriction, so changing the device clock cannot silently release it. Demo developer controls simulate restriction/release only when no real budget/decision is connected. No new reason or shared contract is forced into team services.

Try: Settings -> Developer tools -> Demo: stay home, then close settings and select the small Home restriction badge. Lift demo restriction in developer tools to continue. The normal user view never gets moderation controls.

The formal home-expression skill and long-report selection policy are unchanged in this update; Penny will tune them separately.


## Promotional find update

`ingestFind` may include `isPromotion:true`, `category:'camera'|'clothing'|'food'|'offer'`, and `copy:{en:{title,name,reason,origin,facts,considerations},zh:{...}}`. Promotions use the entryway floor; arbitrary caller placement cannot automatically put them on the tea table. `dismissFind(id)` persists dismissal. `askFind(id, question, {locale:'en'})` passes the current formal expression policy and approved find context to the optional, budget-checked care adapter. Other demo finds do not borrow the camera fixture's owner-preference answers. Original `isDemo` and source markers remain attached. The legacy camera-paper fixture migrates without resurrecting saved/dismissed items.
