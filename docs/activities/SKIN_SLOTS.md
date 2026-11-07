# Skin slots

## Slots and suggested dimensions
插槽与建议尺寸如下；透明装饰图适合 PNG、WebP 或 SVG。

- `avatar.frog`, `avatar.fox`, `avatar.cat`, `avatar.dog`, `avatar.dinosaur`, `avatar.rabbit`, `avatar.penguin`, `avatar.turtle`, `avatar.bear`, `avatar.owl`: square, 256 × 256.
- `cottage.background`: 600 × 250; `cottage.living_room`, `cottage.kitchen`, `cottage.bathroom`: each 200 × 250.
- `plaza.background`: square, 600 × 600; `plaza.fountain`, `plaza.tree`, `plaza.bench`: transparent square images, 256 × 256.
- `postcard.old_station`, `postcard.glass_greenhouse`, `postcard.rooftop_cinema`: 505 × 700; `postcard.stamp`: 110 × 125; `letter.paper`: 800 × 600, suitable behind text.

## Add and preview
将文件放进资源目录，修改清单，然后在本地预览。

Add an SVG, PNG or WebP file under `public/assets/`, then set its slot in `public/assets/skin.json` to a path like `/assets/frog.webp`. Use `null` for the built-in drawing. Run `pnpm dev` and open `/skin` to preview all slots; refresh after changes. Commit the art and manifest together and rebuild/deploy with the normal release process.

## Validation and postcards
错误资源会使检查失败；明信片批准版本保持不变。

`pnpm check` rejects missing files, paths outside assets, unsupported formats, mismatched file signatures, and files over 300 KiB. Fix the reported slot and run the check again. Postcard images and stamps are overlays in the human Home display only: the approved SVG and its version hash remain unchanged. The full-size popup opens the approved original.
