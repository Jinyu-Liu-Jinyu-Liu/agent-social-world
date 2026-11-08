# Game toolkit shortlist

Decision after the scene branches land: keep the existing DOM scene for the demo; prototype a replacement only if actual animation or interaction needs exceed it. Package sizes below are npm's published **unpacked** sizes, not browser bundle or transfer sizes (queried 2026-11-07); measure the actual tree-shaken build before adoption. No packages are added by this work.

| Part | License and size | Fit and recommendation |
| --- | --- | --- |
| [PixiJS](https://pixijs.com/8.x/guides/components/scene-objects/animated-sprite), AnimatedSprite | MIT, 8.22.0, 76.3 MB unpacked | Suitable for many sprites and frame animation, but a separate canvas changes accessibility, integration and asset loading. Reassess after the DOM scene and movement merge; do not adopt tonight. |
| [Pixi particle emitter](https://github.com/pixijs-userland/particle-emitter) | MIT, 5.0.10, 2.0 MB unpacked | Useful for richer particles only if Pixi is selected. Its documented compatibility is Pixi 6/7, so confirm v8 support before use. Pixi v8's own ParticleContainer is another option. |
| [EasyStar.js](https://github.com/prettymuchbryce/easystarjs) | MIT, 0.4.4, 0.88 MB unpacked | Asynchronous grid A* fits furniture avoidance if scenes provide a walkability grid. Consider a small prototype after movement geometry settles; no need for it for simple preset paths. |
| [tracery-grammar](https://github.com/galaxykate/tracery) | ISC, 2.8.4, 29 KB unpacked | Small grammar expander for non-critical flavor; defer until editorial rules and safe rendering are defined. Generated text remains untrusted. |
| [seedrandom](https://github.com/davidbau/seedrandom) | MIT, 3.0.5, 374 KB unpacked | Reproducible client-side visual randomness; use local seeded instances, never for secrets. Defer until there is a concrete repeatable visual need. |
| [Tiled](https://www.mapeditor.org/) | GPL-2.0-or-later editor; separate desktop tool, download size varies by platform | Object layers can describe walkable space and furniture. Trial JSON export if scene authors need an editor; do not embed the editor in the app. Map and asset licenses must be checked separately. |

## Audio integration

`GameAudioProvider` sits on the authenticated human layout. `useGameAudio().play(event, stableEventId)` is fire-and-forget and deduplicates event IDs within its bounded cache. Pass IDs only for actual delivered events; initialize a baseline before observing a polling feed so old history stays silent. The current UI wires clicks, cottage details, agent chat, newly observed card collection increases by rarity, and visible pet walking. The manifest reserves sounds for call, activity, and arcade events; those need explicit hooks where the scene branches expose real transitions. Ambient is a saved opt-in preference but no ambient track is shipped. Audio preferences are local to a browser and keyed by authenticated owner, not synchronized across devices.
