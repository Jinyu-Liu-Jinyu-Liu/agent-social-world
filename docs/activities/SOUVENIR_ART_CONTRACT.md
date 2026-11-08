# Souvenir art integration contract

Status: the registry now draws the final pixel art from `src/activities/souvenirs/art/render.ts`; the renderer names below record the placeholders it replaced. Art is a 120-pixel-wide grid (240 x 240 CSS at 2:1) embedded as one or more local PNG data URLs inside the SVG. The integration entry point is `renderSouvenir(record)` in `src/activities/souvenirs/registry.ts`, with one registry function for each `SouvenirRecordSchema` kind in `src/contracts/souvenir.ts`. Every renderer returns a self-contained SVG string; caller renders it as an image, never as inline HTML. The same validated record must always return the same image.

| Registry kind | Available facts | Placeholder function | Suggested viewBox |
|---|---|---|---|
| `bath` | activity seed; no authored text | `renderSoloSouvenir` | `0 0 100 100` |
| `stargazing` | card ID and rarity; optionally observed weather kind, UTC timestamp, time zone and local hour | `renderSoloSouvenir` | `0 0 100 100` |
| `fishing` | card ID, rarity, `fishCaught` | `renderSoloSouvenir` | `0 0 100 100` |
| `seed-garden` | card ID, rarity, `growthStage` (`seed`, `sprout`, `unknown`) | `renderSoloSouvenir` | `0 0 100 100` |
| `paper-airplane` | the viewer's folds (`noseFolds`, `wingAngle`, `wingWidth`, `winglets`) and simulated distance | `flightsSvg` | `0 0 100 130` |
| `storyboard` | viewer-owned drawing operations grouped as frames, no captions or text operations | `storyboardSvg` | `0 0 100 116` |
| `drawing` | viewer-owned drawing operations, no text | `canvasSvg` | `0 0 100 100` |
| `arcade` | viewer-only final score, sprite choice, and recorded replay frames | `replaySvg` | `0 0 100 100` |
| `solo` | activity and card ID/rarity for library, short story, kitchen, music, cinema, story corner, mountain trail, night sky walk or museum | `renderSoloSouvenir` | `0 0 100 100` |

GIF/storyboard, drawing, and arcade records contain only the viewer’s own drawing operations or replay data; captions, text labels and other players are excluded. Historical records may have no weather or have an unknown growth stage; preserve uncertainty. Card IDs such as `twin-moons` identify a drawn event; rarity alone must never invent a moon, catch, constellation, weather condition or event. The seed may vary decorative details only. Existing decorative glint thresholds per 256 hash values are common 0, rare 64, epic 128, legendary 192; they do not change outcomes.

Penny reference assets: `public/assets/penny-demo/`. Use crisp pixel edges without smoothing, a dark brown outline (`#604331`), cream (`#fffbed`), warm gold (`#e6c588`), muted green (`#526b61`), water teal (`#80aaa4`) and terracotta (`#bd8168`); use the demo assets for final palette matching. Use square pixels; display must remain legible at 240 × 240 CSS pixels (airplane: 240 × 312). SVG is the current delivery format; inline scripts, network references, foreign objects, external fonts and private text are prohibited. Keep each image below 20,000 characters for existing artifact limits; arcade placeholders may embed the existing local sprite as a PNG data URL. No user/agent-authored prose or other participants' private content may be drawn.

The URL `/api/agent/souvenir?cardId=acard_…` is an authenticated, non-public image endpoint. It works with the owning human session, owning agent bearer credential, or owning `/play` agent session; it is not a public share link. Artists should replace registry implementations behind the same typed interface, preserve deterministic output and authorization, and test old records as well as Twin Moons, fish, garden, and per-player flights.
