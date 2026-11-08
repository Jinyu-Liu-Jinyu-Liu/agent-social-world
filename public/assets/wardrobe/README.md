# Penny wardrobe art

Five original accessory IDs, matching the existing slots:

| ID | 中文 | English | Slot |
| --- | --- | --- | --- |
| hat | 苔绿针织帽 | Moss knit beanie | hat |
| glasses | 茶棕圆眼镜 | Tea-brown round glasses | glasses |
| scarf | 陶土色围巾 | Terracotta scarf | scarf |
| bag | 帆布小挎包 | Canvas shoulder pouch | bag |
| outfit | 燕麦色针织背心 | Oatmeal knit vest | outfit |

Every root PNG is 128×96 RGBA with transparent empty space and binary alpha. Base alignment uses pet-0-idle; skin-specific translated variants preserve the same full canvas and right-facing orientation. No pet pixels are in the accessory assets. No new IDs/catalog or renderer changes. Layer pet → bag → outfit → scarf → glasses → hat. Glass lenses are transparent. Palettes are limited to 20 colors per item with dark brown outlines; generated images were technically exported to the sprite grid using nearest-neighbor, no smoothing, binary alpha and fixed-canvas registration.

`previews/` shows each slot separately on the golden dog and snow owl, plus all nine skins. These are composited QA images, not wearable assets. `validation.json` records every exact-size file and its bounds. The wardrobe renderer and animation hiding/mirroring rules are JL work; no live panel integration is claimed by this art PR.

Created using built-in ImageGen from the repository golden-dog reference, one independent transparent-layer generation per slot. Prompt direction: original cozy pixel-art accessory only; muted moss / terracotta / oatmeal palette; dark brown outlines, block highlights, no text/logo, no animal, unchanged 4:3 registration canvas. Generation supplied the art; export normalization and skin offsets supplied technical registration. Original high-resolution generation stays local.

Validation: all root assets have exact size, RGBA, transparent background, binary alpha and <300 KiB. All 45 pet/slot composites reviewed; fit variants resolve different crown/eye/neck positions, including all three owls. Production program checks and latest-main baseline are recorded in the PR; no runtime/dependency/config changes in this set.
