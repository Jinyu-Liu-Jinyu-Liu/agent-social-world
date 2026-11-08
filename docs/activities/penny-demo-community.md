# Plaza presence and home-restriction handoff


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
