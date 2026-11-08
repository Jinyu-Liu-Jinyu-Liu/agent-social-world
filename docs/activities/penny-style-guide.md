# Penny style guide (measured)

Status: reference for the wardrobe and art-kit workers (see `docs/world/WARDROBE_SPEC.md`).
Every number below was measured with Python 3 and Pillow from `public/assets/penny-demo/assets/`. "Approx." marks visual estimates.
The machine-readable palette is `public/assets/penny-kit/palette.json`. The visual sheet is `docs/activities/penny-kit-compare/style-reference.png`.

## 0. The style in one paragraph

Cozy, warm, "painted pixel art". Sprites are drawn at native resolution with a 2-pixel warm dark-brown outline (never black), soft painterly fur with many close tones, no dithering, a 1-pixel near-white catchlight in each eye, and a faint anti-aliased fringe outside the silhouette. Backgrounds are softer: a frontal cozy-room view with 1–2 px dark-hue outlines, gentle gradients, sunlight shafts on the floor, and a warm peach, sage and muted-blue palette. Night versions are the same picture darkened toward blue-violet, with warm lamp pools left bright.

## 1. Asset classes and pixel density

| Class | Size | Effective pixel | Evidence |
| --- | --- | --- | --- |
| Pet frames `animation/pet-<n>-<frame>.png` | 128×96 RGBA | 1 px = 1 art pixel (native) | Only 2.5–5% of horizontal neighbours are identical, and no phase-locked block grid exists (autocorrelation shows no k≥2 peak) |
| Portraits `pet-<n>.png` | ≈80×80 RGBA | native, redrawn | These are not crops of the idle frame (the best-match error is 26–47 per channel). They are separate drawings, about 1.15× the idle body size, with the body filling about 75×75 |
| Props `props/*.png` | 109–120 px wide | native | Same outline and alpha rules as pets, with a solid 2 px outline (§3) |
| Rooms `sofa-v3`, `kitchen-v3`, `storage-v3` | 1086×724 RGB webp | soft, about 2 px, no hard grid | A 2×-downscale-and-reupscale round trip loses 3.1–4.0 per channel (a native pixel plate loses 6.5, a 2×-bicubic-upscaled plate loses 1.2). Dark lines are 1 px wide in 32–59% of runs and 2 px in 26–40% |
| Outdoor scenes `plaza`, `library`, `outdoors` | 768×512 RGB webp | soft, about 1.5–2 px | Round-trip loss 4.6–5.4; dark lines are 1 px in 48–62% of runs |

The backgrounds have no hard pixel grid. The phase test for block sizes 2–8 gives a max/min ratio ≤ 1.3, so nothing is nearest-neighbour upscaled. Diagonal edges still show visible staircase steps of 1–4 px (sofa: 1 px 23%, 2 px 30%, 3 px 23%, 4 px 15%). Treat them as pixel art drawn at roughly half resolution, upscaled smoothly, and then touched up at full resolution.

**Display scale in the app** (`scene-character.tsx`): the 128 px sprite canvas is drawn at 16.8% of the scene width (25.6% in the kitchen, 17.6% in the bathroom).

- In the 1086 px rooms that is 182 px, so **1 sprite px ≈ 1.43 room px** (2.17 in the kitchen).
- On the 768 px plaza it is 129 px, so **1 sprite px ≈ 1.0 plaza px**.
- Sprites render with `image-rendering: pixelated` and `drop-shadow(1px 3px 1px #332a3330)`.

**What this means for new assets**

- Accessory layers (128×96, stacked on a pet): draw at native resolution, pixel for pixel, with the same rules as the pets.
- Icons (48×48 and 96×96) and props: native pixel art. Draw the 96 px version first, or draw 48 px natively and hand-tune it. Do not upscale 48→96 with nearest-neighbour, because Penny's art never shows 2×2 blocks.
- Room backgrounds at 1086×724: draw at 543×362 with 1 px outlines, upscale 2× with BICUBIC, then add 1-px grain (luminance std ≈ 2–3) and redraw the key outlines crisply at full resolution. Measured texture: 1 px grain std is 0.4 on flat walls and 2.7–5.6 on wood and plaster, and the overall high-pass std is 6.7–9.8.
- 768×512 scenes: draw at 384×256 to 512×341 and upscale the same way.

## 2. Palette

All values are sampled. Full ramps are in `palette.json` (`pets`, `environment`, `ui`, `outline`, `accessories`).

### 2.1 Pets: idle frame, interior ≥2 px inside the silhouette, luminance percentiles 5/25/55/82/96

| # | Pet | Outline | Deep | Shadow | Base | Light | Highlight | Second material |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 0 | golden retriever | `#57341e` | `#98623a` | `#cf8f53` | `#e0a462` | `#edb777` | `#f0bd81` | tongue `#b6625e`/`#da7e78` |
| 1 | dachshund | `#391e14` | `#5c3629` | `#773e2b` | `#9d4c31` | `#c1753e` | `#cc8044` | – |
| 2 | German shepherd | `#281b15` | tan `#a46e44` | `#cb8b56` | `#dd9f61` | `#e2a567` | `#e6ac6e` | saddle `#2e201b` `#40342f` `#453934` `#4c3e37` `#614639` |
| 3 | Maine coon | `#34241e` | tabby `#4c3934` | `#614942` | `#8e6d5c` | `#a07e6a` | `#c0967d` | ruff `#c6a288` `#d4b498` `#e4c8ae` `#ecd2b9`; eye green `#8f915a` |
| 4 | Siamese | `#2d1c16` | cream `#c49b76` | `#d9b68f` | `#efd0ad` | `#f0d2af` | `#f1d4b3` | points `#311e18` `#52362c` `#624235` `#6d493b` `#885447`; iris `#4f82a1`/`#629bb9`/`#83bedc` |
| 5 | Persian | `#543d37` | `#c9b0a0` | `#e1ccbe` | `#f4e4d5` | `#f5e6d8` | `#f6e8d9` | pink `#ae7468`/`#d69285`/`#dd9d90`; iris `#6591ad`/`#79b7d8`/`#93c8e4` |
| 6 | snowy owl | `#473632` | `#c8b5aa` | `#dac8bd` | `#edded0` | `#f3e5d7` | `#f5e7d9` | markings `#443330` `#5c4a48` `#705d5a` `#83706a`; iris `#d19829`/`#e3af2f`/`#f4c440` |
| 7 | barn owl | `#492a1c` | face `#dcb896` | `#e8c9a8` | `#f2d8bc` | `#f3dbbf` | `#f4dcc2` | wing `#6d4737` `#946040` `#b17244` `#c7864d` `#dc9d5d` |
| 8 | great grey owl | `#32221f` | `#3f2d2b` | `#715b58` | `#9a837c` | `#b59f95` | `#cab7ab` | iris `#cf9f2a`/`#e1ae18`/`#f0c137` |

Shared features:

- Pupils are `#1a110d`–`#1e181b` (almost black, but warm).
- Catchlights are `#f5efed`–`#ffffff`.
- Dog noses are `#1c130e`–`#38251a`, with a 1-row lighter top edge (`#896556` on pet 0).

### 2.2 Environment: k-means centres, dark → light, then the same region at night

| Material | Day | Night |
| --- | --- | --- |
| Living-room wall (plaster) | `#e7b69f` `#e9b9a1` `#ecbea5` | `#57455b` `#5a475d` `#5d495f` |
| Kitchen wall | `#a7877d` `#d0a794` | `#272f4a` `#2d3450` |
| Wood floor | `#cd845b` `#da9064` `#e39767` `#ea9e6a` | `#583b3f` `#644345` `#6c4748` `#754c49` |
| Furniture wood, sunlit | `#9f5429` `#e88f4a` `#faa354` `#fdb664` | `#b5653b` `#db7c3c` `#f49543` (lamp-lit) |
| Furniture wood, shade | `#81472c` `#884a2e` `#904f2e` | `#3c2015` `#623625` `#784023` |
| Door wood | `#9e5936` `#b96c40` `#cb7b49` | `#311c1f` `#472b2d` `#5e3b3b` |
| Sofa fabric (sage) | `#565f3d` `#80804c` `#9e9252` `#f4cc73` (sunlit) | `#2f312b` `#4b4b3d` `#5d573f` `#8a734b` |
| Blue textile (rug, book, check) | `#3e597e` `#4b6085` `#5e769c` `#627da3` `#9294a8` | `#1c2843` `#3c4463` |
| Cream textile (blanket, cup) | `#d9b59f` `#eec5a6` `#fddebd` | – |
| Stone paving | `#caa590` `#ddb399` `#e7bc9e` `#f4c6a2` | `#434157` `#504a5e` `#595162` `#6c5960` |
| Foliage | `#3b5944` `#5b733a` `#9da230` `#c1bb30` | `#031a28` `#0d2629` `#19302a` `#334529` |
| Water | `#35658d` `#60ade1` `#88c4ea` | `#052d5f` `#173c7d` `#306095` |
| Sky (window) | `#99d5f6` `#f4fafb` | `#061537` `#061a43` |
| Iron (bench, lantern) | `#292d33` `#3f4247` `#696463` | `#1a1c21` |
| Lamp light | shade `#fab779` `#fbcd97` `#fee3af` | glow `#e69550` `#fbbb67` `#fedd92` `#fef9d9`; lantern `#7b3d0b` `#e09b34` `#fcd96c` |

The UI chrome (from `src/components`) uses paper `#fffbed`, card `#f6f0db`, line `#bbae8f`, border `#d4c4a3`, heading `#604331`, body text `#725b49`, sage `#768465`, and badge `#b67850`.

### 2.3 Day vs night

Night is not a uniform filter. It is a per-channel darken that pushes toward blue-violet, after which warm lamp pools are painted back in.

- The pixel correlation between day and night is only 0.32–0.79, because lighting is repainted, not just multiplied.
- Mean luminance ratio, night/day: 0.44 (plaza) to 0.68 (library).
- Channel ratios: R 0.47–0.73, G 0.48–0.69, B 0.60–0.82. Blue always keeps the most.
- Least-squares fit over all six scenes, for darkened pixels: `R' = 0.63·R − 18`, `G' = 0.47·G + 7`, `B' = 0.51·B + 16`. The per-scene MAE is 12–23, so the fit is a good starting point that still needs hand work.
- Lamp pools: 0.5–4.3% of pixels are brighter at night than by day. Lit colour medians are `#c68954`–`#f3ac65`, and the cores reach `#fedd92`/`#fef9d9`.
- Sunlight shafts on the floor and walls disappear at night. Windows become `#061537` with tiny stars.
- Sprites are not given night variants. The original demo dims them with `filter: brightness(var(--pet-light))` instead.
- Recipe for a new night background: apply the fit above to the day art, multiply by a soft radial falloff that is darker at the edges, then add each lamp as an additive warm radial gradient (`#fbbb67` at alpha ≈ 0.55 in the centre fading to 0 over 120–200 px) plus a bright core `#fedd92`. Remove any sun shafts first.

## 3. Outline

| Property | Measurement |
| --- | --- |
| Colour | A **warm dark brown, darkened from the fill hue**, not a fixed colour and never black or grey. HSV of the outlines: hue 9–23°, saturation 0.30–0.66, value 0.16–0.34. Dark-coated pets get darker outlines (`#281b15`–`#391e14`), golden ones mid (`#57341e`, `#492a1c`), white ones the lightest (`#543d37`, `#473632`). Rule of thumb: fill hue, saturation × 0.9, value × 0.3 (clamped 0.16–0.34) |
| Props | `#33221f`–`#3e251f` on warm or cream objects. The green drawer uses a green-black `#212113`, so prop outlines follow the object hue too |
| Thickness (sprites) | 2 px. The outer ring is always the outline colour (mean luminance 33–72 against a fill of 89–214). On 50–65% of the perimeter the second ring inward is also outline-dark; elsewhere it is the deep tone, which reads as a 1.5 px line. Measured run of dark pixels from the edge: 1 px ≈20%, **2 px ≈40%**, 3 px ≈13%, ≥4 px ≈20–25% (the ≥4 px cases are dark fur areas that merge with the line) |
| Thickness (props) | A solid 2 px dark ring (luminance by depth: 47, 53, then 162) |
| Lit edges | **Not broken.** Outline luminance is the same on top, right, bottom and left (within ±8). No sel-out and no light-coloured outline segments: under 3% of edge pixels are brighter than outline + 50 |
| Interior lines | Same colour as the outline, 1 px: ear insides, leg separations, mouth, wing feathers, fur clumps. They cover 3–15% of interior pixels (Persian 3%, great grey owl 15%). Fur clump lines are short broken curves, 3–6 px each |
| Silhouette edge | Hand-stepped curves: runs of 1–3 px per step, no jaggies wider than 4 px. Fur silhouettes (pets 0, 3, 5) have 1–2 px notches and tufts every 4–8 px |

## 4. Shading

- **Tone count**: per material, think of a 5-step ramp (deep, shadow, base, light, highlight) plus the outline. In practice Penny's fur is painterly: 1,100–2,000 unique colours per sprite, and the local 3×3 luminance std is 9–27, so every area has small ±6–10 luminance variation. To match, draw with the 5-step ramp and then add per-pixel jitter of ±4–8 in luminance inside fur (not on eyes, nose or outline).
- **Step size**: luminance gaps of about 10–25 between neighbouring ramp tones (pet 0 fur: 98→150→164→183→190). The deep tone is used under the chin, under the body and between the legs.
- **Light direction**: soft, from the **top and front** (the sprite faces right, so light comes from the upper right). Rim luminance just inside the outline, relative to the body median: N 0.75, E 0.76, NE 0.69, SE 0.69, S 0.64, W 0.63, SW 0.61. The difference is small, so shading is mostly form-based, not dramatic. When mirrored, the light flips with the sprite; that is fine because layers are mirrored together.
- **Highlight rule**:
  1. Eyes: a 1 px-wide, 1–4 px-tall near-white catchlight (`#f5efed`–`#ffffff`) in the upper part of the pupil. The pupil is a dark blob of 14–31 px (about 4×5 to 6×6). Owls and cats add a saturated iris ring around the pupil.
  2. Nose: a 1-row lighter top edge.
  3. Fur: the highlight tone sits on the top of the head, the brow and the chest ruff, in short 2–4 px strokes. Never a specular white blob.
  4. Props: one cream-white glint (`#fdf7ed`) on glazed or round surfaces (cup and teapot rim, knob).
- **Dithering**: none. Checkerboard 2×2 patterns make up 0.1% of interior blocks.
- **Cast shadow**: not drawn into the sprite. It is a CSS drop-shadow plus an ellipse.

## 5. Edges and alpha

| Zone | Alpha |
| --- | --- |
| Interior | 251–253 (median 253). The files are not fully opaque; drawing at 255 is visually identical, but use 253 if you want byte-level parity |
| Outline ring (the outermost opaque px) | median 244, p25 225, p5 155. The outer outline is slightly soft on curves |
| One ring outside the silhouette | 27% alpha 0, **47% alpha 1–15**, 14% 16–63, 12% 64–127. Its RGB is the outline colour (median a little lighter, e.g. `#734d30` next to `#57341e`) |
| Further out | A few stray alpha 1–4 specks up to 3 px away; these are artefacts and need not be copied |

The practical rule: after drawing a hard silhouette, add a 1 px outer fringe in the outline colour, with alpha ≈ 60–110 where the edge runs diagonally (the stair corners) and ≈ 8–24 on straight runs. Inside, use a 1 px outline at alpha ≈ 240. Never leave white or black halo pixels.

## 6. Proportions and perspective

### 6.1 Sprites: idle frame, 128×96 canvas, facing right, feet on y = 91

| # | Bbox x | Bbox y | Head top y | Eye y (back, front eye x) | Head width at eye row (approx.) | Neck y (approx.) | Head share of height (approx.) |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 0 retriever | 34–93 | 27–91 | 27 | 39–42 (74, 85) | ≈40 (ears included) | 55 | ≈43% |
| 1 dachshund (lying) | 33–93 | 44–91 | 44 | 54–56 (78, 88) | ≈33 | 66 | ≈46% |
| 2 shepherd | 35–91 | 23–91 (ear tips) | 23 (skull ≈36) | 43 (75, 85) | ≈35 | 58 | ≈50% with ears |
| 3 Maine coon | 36–91 | 25–91 (tufts) | 25 (skull ≈35) | 46–47 (72, 83) | ≈34 | 60 | ≈52% with ears |
| 4 Siamese | 37–90 | 28–91 | 28 (skull ≈36) | 47 (71, 82) | ≈30 | 60 | ≈50% with ears |
| 5 Persian | 34–93 | 34–91 | 34 | 48–49 (71, 83) | ≈41 | 62 | ≈49% |
| 6 snowy owl | 35–92 | 26–91 | 26 | 38 (72, 86) | ≈41 | 52 | ≈40% |
| 7 barn owl | 38–89 | 28–91 | 28 | 44 (≈72, 84) | ≈38 | 57 | ≈45% |
| 8 great grey owl | 35–92 | 22–91 | 22 | 43 (≈70, 83) | ≈46 | 60 | ≈55% |

- These are chibi proportions: the head is 40–55% of total height, and the eyes sit 12–20 px below the head top, in the front half of the head (x ≈ 70–88).
- Bodies are about 52–61 px wide and 48–70 px tall in idle.
- Walk frames widen to x 26–101 and can rise to y 16. Owls in flight span x 13–113 and reach y 4.
- Sleep frames drop the head top to y 43–61 for dogs and cats; owls keep it at y ≈ 17–20.
- The dressing worker should measure anchors per frame and not reuse these idle values.

### 6.2 Rooms (1086×724)

- **Camera**: frontal one-point view. The back wall is parallel to the picture plane; the camera is at about standing eye height and looks slightly down.
- **Wall/floor line**: y ≈ 330–370 in the sofa room (0.45–0.51 of the height), y ≈ 500–520 in storage and kitchen (0.70). Floor planks converge gently, and the left side walls (door, window) are drawn in shallow perspective.
- **Scale**: a pet (≈60 sprite px ≈ 86 room px wide, ≈93 px tall) is about 0.23× the sofa width (sofa ≈ 374 px) and 0.6× the sofa height (≈154 px). The coffee table is ≈227 px wide. A pet sitting on the sofa seat reaches roughly the top of the sofa back (see section 7 of the reference sheet).
- **Composition**: furniture sits along the back wall, sunlight shafts fall diagonally from the upper left window, and plants (trailing pothos) frame the corners.

### 6.3 Plaza and outdoors (768×512)

- A higher three-quarter view (approx. 25–35° downward). Circular forms become ellipses with height/width ≈ 0.3–0.45 (the fountain basin ≈ 180×55 px; the paving ring spans x 0–768 and y ≈ 150–470).
- Benches, lanterns and the stall are drawn in the same three-quarter view, with a visible top face and front face.
- The scene is framed by foliage and flower beds in the corners, and the shop stall sits in the upper right.

## 7. Do / don't

### Accessories (128×96 layers)

- **Do** draw on the pet's own pixel grid, pixel for pixel, with a 2 px outline in the pet's outline colour (or `outline.props` for objects), a 4–5 tone ramp, light from the upper right, and one highlight stroke.
- **Do** let the item cover the pet's outline where it overlaps, and redraw the outline around the item's own silhouette. Brims and scarves overlap the head and neck by 1–2 px.
- **Do** keep items small and chunky. A hat is about 1.0–1.3× the head width and 8–14 px tall. Glasses are 2 rings of 5–7 px diameter with a 1 px dark-metal line.
- **Don't** use pure black (`#000`), pure white (`#fff`) except for the 1 px catchlight, neon saturation, gradients wider than 3 px, or dithering.
- **Don't** anti-alias interior edges. The only soft pixels are the outer 1 px fringe.

### Icons (48×48 and 96×96)

- **Do** use the same outline (`#3c2620`-ish, 2 px at 96, 1–2 px at 48), the cream, sage and muted-blue palette, top-right light, 1 highlight, and a transparent background with the alpha fringe. Fill about 80% of the canvas.
- **Don't** use flat vector glyphs, emoji or hard drop shadows. A soft `#6f533529` shadow is applied by CSS where needed.

### UI frames (chat, phone; 9-slice)

- **Do** use paper `#fffbed` or card `#f6f0db` for the fill, a wood or line border (`#816248` / `#bbae8f`), a 2 px dark-brown outer outline, and slightly rounded pixel corners (a 3–4 step stair). Keep corner art inside the slice insets.
- **Don't** add bevels, glows or strong inner shadows. The UI is quiet and paper-like.

### Scenes (bathroom, shop, map)

- **Do** reuse Penny's materials (wood floor, peach plaster, sage and blue fabrics, trailing plants, framed landscape, wicker baskets), her frontal room camera with the wall/floor line at 0.45–0.70 of the height, and sun shafts from the upper left.
- **Do** make the night version with the §2.3 recipe and add the lamp pools.
- **Don't** put hard nearest-neighbour 2× blocks in backgrounds, and don't leave large flat untextured fills.

## 8. Code-drawing recipe (Python + Pillow)

```python
from PIL import Image, ImageFilter
import random

def draw_layer(paint):
    """paint(img) draws hard-edged, fully opaque pixels at native size (128x96)."""
    img = Image.new("RGBA", (128, 96), (0, 0, 0, 0))
    paint(img)                      # 1. flat fills from the 5-step ramp (base first, then shadow below/left, light top/right)
    return img

def jitter(img, amount=6, seed=1):  # 2. painterly texture, interior only; deterministic
    rnd = random.Random(seed); px = img.load()
    for y in range(img.height):
        for x in range(img.width):
            r, g, b, a = px[x, y]
            if a == 255 and (r + g + b) > 150:   # skip outline, pupils
                d = rnd.randint(-amount, amount)
                px[x, y] = (max(0, min(255, r + d)), max(0, min(255, g + d)), max(0, min(255, b + d)), a)

def outline(img, color, inner=True):  # 3. 2 px warm outline drawn on the outermost opaque pixels
    a = img.getchannel("A"); px = img.load(); W, H = img.size
    solid = lambda x, y: 0 <= x < W and 0 <= y < H and a.getpixel((x, y)) >= 128
    edge = [(x, y) for y in range(H) for x in range(W) if solid(x, y) and
            any(not solid(x + dx, y + dy) for dx, dy in ((1,0),(-1,0),(0,1),(0,-1)))]
    for x, y in edge: px[x, y] = (*color, 240)
    if inner:                         # second ring: outline colour on ~55% of the perimeter (use the deep tone elsewhere)
        for i, (x, y) in enumerate(edge):
            for dx, dy in ((1,0),(-1,0),(0,1),(0,-1)):
                if solid(x+dx, y+dy) and (x+dx, y+dy) not in edge and (i // 3) % 2 == 0:
                    px[x+dx, y+dy] = (*color, 253)

def fringe(img, color):               # 4. 1 px outside fringe; stronger on diagonal stair corners
    a = img.getchannel("A"); px = img.load(); W, H = img.size
    solid = lambda x, y: 0 <= x < W and 0 <= y < H and a.getpixel((x, y)) >= 128
    for y in range(H):
        for x in range(W):
            if solid(x, y): continue
            orth = sum(solid(x+dx, y+dy) for dx, dy in ((1,0),(-1,0),(0,1),(0,-1)))
            diag = sum(solid(x+dx, y+dy) for dx, dy in ((1,1),(-1,1),(1,-1),(-1,-1)))
            if orth >= 2: px[x, y] = (*color, 96)        # inner corner of a stair
            elif orth == 1: px[x, y] = (*color, 16)      # straight run
            elif diag: px[x, y] = (*color, 6)
```

The order is: fills, then interior 1 px lines in the outline colour, then `jitter`, then `outline`, then highlight pixels (catchlight and one 2–4 px light stroke), then `fringe`. Save as PNG RGBA.

For backgrounds: draw at half size with the same steps (1 px outline, no fringe), resize 2× with `Image.BICUBIC`, add grain (Gaussian noise with luminance std ≈ 2–3, fixed seed), and re-stamp the important outlines at full resolution with a 1–2 px dark hue of the local material.

**Self-check before shipping**, using the measurement scripts' logic:

- The outline median luminance is 30–75, with hue 9–25° for warm items.
- Less than 3% of edge pixels are brighter than outline + 50.
- Interior luminance std in 3×3 windows is about 8–25.
- The outer ring is mostly alpha 1–15 with a few 60–110.
- Compare the new asset side by side with Penny's at the same scale in `docs/activities/penny-kit-compare/`.
