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
