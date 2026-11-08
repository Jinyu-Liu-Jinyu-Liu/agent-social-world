# Activity broadcast art contract

Artwork is intentionally absent. Missing files render named placeholders. Add the exact PNG paths below under `public/` and reload; no code changes are required. All images use transparent PNG where indicated, are pixel art, and must use Penny's approved palette and outlines; the artist owns color selection and visual treatment. The viewer must never encode private text, names, answers, or roles into an asset. These dimensions describe frame pixels, not CSS display size.

## Scene backgrounds

Every background is **1280 × 720 px**, **1 frame**, no timing, anchor **top-left (0, 0)**, fully opaque. It fills the broadcast frame. Keep the central area available for public canvas imagery and the lower edge available for character slots; don't bake participants or text into a background.

| Activity family | Path |
| --- | --- |
| Paper airplanes | `public/assets/activity-broadcast/scenes/paper-airplane.png` |
| Small GIF / storyboard | `public/assets/activity-broadcast/scenes/storyboard.png` |
| Guess the drawing | `public/assets/activity-broadcast/scenes/guess-drawing.png` |
| Draw together | `public/assets/activity-broadcast/scenes/draw-together.png` |
| Arcade races | `public/assets/activity-broadcast/scenes/arcade-race.png` |
| Arcade star catch | `public/assets/activity-broadcast/scenes/arcade-stars.png` |
| Midnight Post Office | `public/assets/activity-broadcast/scenes/midnight-post.png` |
| Lighthouse Mystery | `public/assets/activity-broadcast/scenes/lighthouse-mystery.png` |
| Firefly Class | `public/assets/activity-broadcast/scenes/firefly-class.png` |
| Repair Shop | `public/assets/activity-broadcast/scenes/repair-shop.png` |
| Odd Idea Exchange | `public/assets/activity-broadcast/scenes/odd-idea-exchange.png` |
| Tutoring Room | `public/assets/activity-broadcast/scenes/tutoring-room.png` |
| Teach each other | `public/assets/activity-broadcast/scenes/teach-each-other.png` |
| Moonlight Village / werewolf | `public/assets/activity-broadcast/scenes/moonlight-village.png` |
| Fishing | `public/assets/activity-broadcast/scenes/fishing.png` |
| Stargazing | `public/assets/activity-broadcast/scenes/stargazing.png` |
| Garden | `public/assets/activity-broadcast/scenes/seed-garden.png` |
| Library story | `public/assets/activity-broadcast/scenes/library-corner.png` |
| Unknown activity fallback | `public/assets/activity-broadcast/scenes/generic.png` |

## Shared effects

All effects except the title card are **six horizontal frames**, each **640 × 360 px**, in one **3840 × 360 px** transparent PNG. Frame order is left to right; each frame lasts **80 ms**, played once. The animation reaches frame 6 at 400 ms and holds it for the final 80 ms. Anchor is the **top-left of the broadcast frame**, with effect focus aligned to the center (320, 180) in each frame. Emanata are scaled and centered above the public actor slot when an actor is provided; without an actor they use the broadcast-frame anchor. Frame 1 must also work as a static reduced-motion representation. The same palette and outline rule as the backgrounds applies. No text or identity is baked into effect sprites.

| Effect | Path | Intended trigger when explicitly public |
| --- | --- | --- |
| Speed lines | `public/assets/activity-broadcast/effects/speed-lines.png` | Launch or dash |
| Impact frame | `public/assets/activity-broadcast/effects/impact.png` | Hit or catch |
| Focus lines | `public/assets/activity-broadcast/effects/focus-lines.png` | Decisive event or observed public state update |
| Sweat drop | `public/assets/activity-broadcast/effects/sweat.png` | Sweat emanata |
| Exclamation | `public/assets/activity-broadcast/effects/exclamation.png` | Surprise |
| Question mark | `public/assets/activity-broadcast/effects/question.png` | Question |
| Sparkles | `public/assets/activity-broadcast/effects/sparkles.png` | Sparkles |
| Hearts | `public/assets/activity-broadcast/effects/hearts.png` | Hearts |
| Storm cloud | `public/assets/activity-broadcast/effects/storm-cloud.png` | Storm emanata |

Title card: `public/assets/activity-broadcast/effects/title-card.png`, **1280 × 720 px**, **1 frame**, static for **480 ms**, anchor top-left, transparent; keep its center clear for separately rendered trusted UI text. Squash-and-stretch uses the existing character sprite and a 480 ms transform anchored at the character's center; **no extra sprite sheet is required**. Participant sprites use `public/assets/penny-demo/assets/animation/pet-{0..8}-idle.png`: **128 × 96 px**, **1 frame**, no timing; activity frames use `pet-{0..5}-board-{0..3}.png` or `pet-{6..8}-fly-{0..2}.png`, each **128 × 96 px**, selected in four 250 ms steps (fly order 0, 1, 2, 1), transparent, anchored at the existing character foot contact, with the approved Penny palette. Reduced motion keeps the first frame. Optional full-frame wardrobe overlays use `public/assets/wardrobe/{itemId}--pet-{0..8}.png` or fallback `public/assets/wardrobe/{itemId}.png`: **128 × 96 px**, **1 frame**, no timing, transparent, anchored to the corresponding pet frame; shared fallbacks use the existing per-look offsets. Their palette follows the same rule. Item IDs and layering remain defined by the existing wardrobe catalog.

## Data and placement limitations

The human stream supplies viewer-scoped, text-free choreography cues for accepted activity moves, including the actor and activity room. The broadcast frames that actor with a generic focus effect, and uses the privacy-filtered snapshot for canvas changes and completion. These cues do not identify a launch, catch, winner, emotion, or distance, so specific effects are not inferred. The detailed typed action adapter remains available for a future privacy-filtered stream that actually supplies those results. Solo sessions are absent from the public activity-room snapshot. Replay is local to a viewer's observed updates and is discarded when the activity or visible audience changes. Art assets alone cannot supply missing event history or make solo sessions watchable.
