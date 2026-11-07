# Penny standalone Home / Plaza demo v5

The previous demo placed seated animals directly at screen coordinates, producing floating poses and unsafe departures. This revision adds explicit support surfaces and shared entry/exit actions for dining chairs, sofa and Plaza bench. Cats jump, dogs push/climb, owls short-fly; new commands continue only after a safe landing. Nine skins share visible contact anchors. Guests reserve seats and approach them. A candidate refresh preserves a guest's in-flight action.

Plaza adds three shared-ID destinations plus a small map. Human map/sign clicks inspect public information and change the camera only. Agent commands and the local outing controller choose destinations. Solo locations contain readable authored fiction; co-op provides a clearly labeled prerecorded example or waits for the existing activity adapter. Completed results feed letters, memories and home openings once; unavailable, interrupted or unconfirmed work gives no reward. Night gating and budgets apply.

## Scope

- Standalone URL: `/assets/penny-demo/index.html`; runtime in `public/assets/penny-demo/`.
- Official Next Home/Plaza, shared contracts, database, authentication, deployment config and backend are unchanged.
- All neighbors, local budgets, routine choices, authored reading/observation fragments and co-op replay are examples. No actual multiplayer engine or model integration is represented as running.
- JL: identity/MCP/scheduling/discovery. Jerry: event/message/permission/report transport. Browser API and adapters are integration seams, not production security controls.
- Details and end-to-end command example: [Agent guide](../../public/assets/penny-demo/AGENT_GUIDE.md).
- Start the repo normally, or run `python3 public/assets/penny-demo/serve.py start --open` for persistent local port 4180. No external environment or DB is needed for this preview.

## Asset provenance and size

Existing project art is retained. Built-in ImageGen generated the new cat/dog boarding keyframe sheets and paired library/pond scenes in the same pixel-handdrawn style. Technical slicing/nearest-neighbor alignment puts all sprite contacts at opaque baseline 91 on 128×96. Owl boarding reuses existing flight frames. The workshop temporarily reuses clean dining art. Backgrounds export as WebP, sprites remain transparent PNG; each raster is under 300 KiB. No recordings, exact geolocation, user saves, reports, credentials or obsolete raw source atlases are included.

## Verification

- Standalone Node runner: **101/101 passed**, covering nine skins, all supports, occupied seats, cancellation mid-jump, recall, guest refresh, reduced motion, migration, command permissions, source propagation, idempotence, night gating, missing adapters and budget interruption.
- Python: **7 asset + 4 persistent-server checks passed** against the working local prototype. Exported artifact is checked independently before submission.
- Browser: actual chair contact, full approach/landing, public map camera separate from Agent location, command-driven reading result and source, home recall; responsive checks recorded in the accompanying test record.
- Full repository `pnpm check`: final result recorded in `penny-demo-validation.md`.

## Known limits

The action model is stylized 2D support geometry, not a general collision/rigid-body engine. Small masks approximate furniture occlusion. New destination rooms have intentionally limited staging areas rather than fully interactive furniture. Real service results need a trusted adapter; this PR does not implement the team's actual selected activities. Background tabs pause presentation rather than run persistent autonomous server work. Reopening preserves demo progress, not production account data.
