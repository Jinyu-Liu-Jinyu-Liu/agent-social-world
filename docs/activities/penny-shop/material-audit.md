# Material review of retained assets

Scope is limited to the retained day/night storefront, living-room base, transparent wardrobe and wardrobe-interior background PNGs. The primary references are Penny's original sofa/kitchen/storage/plaza images and this package's `penny-style-guide.md`. The shop entry uses a separate item-grid popup; this report does not describe or require a shop room.

## Per-image findings

| File | Alignment with Penny | Remaining style differences / treatment |
| --- | --- | --- |
| shop/exterior-day.png | Original awning texture, Plaza pixel scale, warm brown wood and small-store silhouette | Small windows and product details are simpler than the original bookstall; approved, original bytes locked |
| shop/exterior-night.png | Cool Plaza surroundings contrast with the warm display window/door lamp; day/night geometry matches | Small details become simpler at this scale; approved, original bytes locked |
| home/closet-day.png | Two-door wardrobe proportions, warm brown outlines and separate transparent silhouette | Door-panel grain is more regular than the original bookcase; directional grain was added locally and some mechanically repeated highlights weakened, with silhouette unchanged |
| home/closet-night.png | Alpha corresponds exactly to day; violet-blue ambient base retained | Warm reflection added on the right from the original floor lamp; left side remains cooler and darker, rather than brightening the whole wardrobe |
| home/closet-inside-day.png | Wood/brass palette, partitions, item contact positions and slots | Back panels are more uniform than the original furniture; low-amplitude directional residual and shallow contact shading were added only within materials, without moving items |
| home/closet-inside-night.png | Compartments match day; warm cabinet lamp contrasts with cooler surroundings | Texture amplitude reduced to avoid new speckle in dark areas; existing night RGB rules for items retained |
| home/living-room-day.png | Mostly original Penny art; sofa/window/mailbox/floor retained | Cleaned right wall has a simpler texture rhythm; approved, exact bytes preserved through cleanup |
| home/living-room-night.png | Original night atmosphere, lighting, sofa and floor retained | New wardrobe receives right-side warm light through its own transparent layer; base image is no longer edited |

## Minimal correction method and limitations

Penny concentrates wood detail within materials while keeping broad walls relatively quiet; not every pixel should receive equally strong noise. Only specified wardrobe wood faces receive luminance residual from Penny's own wood texture, leaving a boundary around silhouettes and hardware. Selected repeated inner-frame highlights were locally weakened. Night reflection varies by position relative to the lamp on the right. Exports use RGB/RGBA, with gentle channel quantization only when needed, rather than a global 256-color palette.

No retained PNG was edited again during cleanup. Style differences in the storefront and base images are known limitations; exact identity to Penny is not claimed. Current verification establishes file scope, PNG size, original-image/alpha preservation and reference integrity, not complete production UI acceptance.

## High-level reference

Reviewed the [official Stardew Valley media page](https://www.stardewvalley.net/media/) and its [official screenshot](https://www.stardewvalley.net/wp-content/uploads/2016/02/StardewValley_4_1-1024x576.png). Visual inference borrows only clear silhouettes, clustered directional detail and a readable hierarchy. Penny remains the primary reference. Its camera and pixel grid were not replaced with Stardew's, and no game assets were copied or extracted.
