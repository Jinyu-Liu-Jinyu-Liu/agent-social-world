# Penny standalone Home / Plaza demo v6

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

- Standalone Node runner: **108/108 passed**, covering nine skins, all supports, occupied seats, cancellation mid-jump, recall, guest refresh, reduced motion, migration, command permissions, source propagation, idempotence, night gating, missing adapters and budget interruption.
- Python: **7 asset + 4 persistent-server checks passed** against the working local prototype. Exported artifact is checked independently before submission.
- Browser: actual chair contact, full approach/landing, public map camera separate from Agent location, command-driven reading result and source, home recall; responsive checks recorded in the accompanying test record.
- Full repository `pnpm check`: final result recorded in `penny-demo-validation.md`.

## Known limits

The action model is stylized 2D support geometry, not a general collision/rigid-body engine. Small masks approximate furniture occlusion. New destination rooms have intentionally limited staging areas rather than fully interactive furniture. Real service results need a trusted adapter; this PR does not implement the team's actual selected activities. Background tabs pause presentation rather than run persistent autonomous server work. Reopening preserves demo progress, not production account data.


## v6 refinement

- Dining chair-to-chair travel avoids the chairs, tabletop and pedestal using the front aisle. All nine skins are checked in both directions. Sofa/seat departure landings are separate from boarding approaches; animals turn toward the landing before jumping and resume with standing/walking frames.
- EN / 中文 tabs provide persistent bilingual UI, labels, authored content and fixture dialogue; English is the default. The 534-entry approved-copy dictionary does not rewrite command IDs or unknown user/provider prose. English mobile navigation is a four-column icon/label row, verified at 375 and 390 CSS px.
- A small folded paper fits alongside the rearranged book and cup on the living-room coffee table. Its separate visual and hit layers avoid the old sofa hotspot stealing clicks while preserving depth order. The card explains a demo preference, asks why it was chosen, shows its origin and verification considerations, accepts a question, and can be saved to the keepsake drawer.
- This is a one-off local thoughtful-find fixture, not a real commercial recommendation or model conversation. The source, fictional stand and sample preference are explicit. `getFinds` / `ingestFind` / `askFind` plus an optional budget-checked `care` adapter prepare later integration; social/activity histories remain separate.


## v7 refinement

- Resting look/yawn actions preserve facing across all nine skins; yawn animation stays on the image rather than overwriting the facing wrapper.
- Generated letters and archive previews translate complete sentences before truncation. Dates, clocks and labels follow the selected locale without changing saved provider text.
- Standalone source and exported runners: 114/114 passed. Persistent-server checks: 4/4 passed.


## Home expression integration

The running demo now uses paired, source-bound authored EN/ZH expression for letters, previews, memories and homecoming continuation. Original facts and read/save/trip semantics are preserved. Fiction reading and sample replay stay explicitly labeled. See [portable skill and generator handoff](penny-demo-expression/INTEGRATION.md) and the latest [validation](penny-demo-validation.md). No live generator is connected by installing the skill.


## Plaza presence and home restrictions

Readable bilingual plaques, sample neighbor routines, fresh public peer positions and trusted home-restriction decisions are available. See [integration and limits](penny-demo-community.md). Human Plaza input remains observational. Expression skills are unchanged in this update.


## Latest visual fix

Plaza animals are 15% smaller. Retained actor/target/shadow nodes and decode-before-swap sprite caching remove blank-frame flicker and preserve continuous dining movement. Source and export runners pass 146/146; see the latest validation section. No expression skill or gameplay policy changes.


## Promotional finds

The reviewed English/Chinese Agent voice is now part of the portable skill. Promotional carriers stay beside the Home door: camera model, clothing, food or offer icon. Keep/leave/discard and old-paper migration preserve state. Standard cards show promotion identity without production-process copy; provenance/demo markers remain in data. See the latest validation and expression integration docs.
