import { readFileSync, realpathSync, statSync } from "node:fs";
import { resolve, sep } from "node:path";
import { z } from "zod";

// Keep the schema independent of the edited manifest so missing and extra slots fail.
const slots = ["avatar.frog", "avatar.fox", "avatar.cat", "avatar.dog", "avatar.dinosaur", "avatar.rabbit", "avatar.penguin", "avatar.turtle", "avatar.bear", "avatar.owl", "cottage.background", "cottage.living_room", "cottage.kitchen", "cottage.bathroom", "plaza.background", "plaza.fountain", "plaza.tree", "plaza.bench", "postcard.old_station", "postcard.glass_greenhouse", "postcard.rooftop_cinema", "postcard.stamp", "letter.paper", "solo.fishing", "solo.stargazing", "solo.library-corner", "solo.seed-garden", "cottage.living_room.desk", "cottage.living_room.board", "cottage.living_room.bookshelf", "cottage.living_room.music", "cottage.living_room.sofa", "cottage.living_room.window", "cottage.kitchen.fridge", "cottage.kitchen.stove", "cottage.kitchen.table", "cottage.bathroom.tub", "cottage.bathroom.mirror", "cottage.bathroom.shelf", "activity_room.background", "activity_room.post_office", "activity_room.classroom", "activity_room.game_tables", "activity_room.quiet_corners"] as const;
const schema = z.object(Object.fromEntries(slots.map(slot => [slot, z.string().nullable()]))).strict();
export function validateSkin(value: unknown, root = process.cwd()) {
 const parsed = schema.safeParse(value);
 if (!parsed.success) throw Error(`Skin manifest: ${parsed.error.message}`);
 const assets = realpathSync(resolve(root, "public/assets"));
 for (const [slot, path] of Object.entries(parsed.data)) {
  if (path === null) continue;
  if (!/^\/assets\/(?:[A-Za-z0-9_-]+\/)*[A-Za-z0-9_-]+\.(?:svg|png|webp)$/i.test(path)) throw Error(`Skin manifest ${slot}: invalid path or type: ${path}`);
  let file: string;
  try { file = realpathSync(resolve(root, "public", path.slice(1))); } catch { throw Error(`Skin manifest ${slot}: missing file: ${path}`); }
  if (!file.startsWith(assets + sep)) throw Error(`Skin manifest ${slot}: path escapes assets`);
  const stat = statSync(file);
  if (!stat.isFile() || stat.size > 300 * 1024) throw Error(`Skin manifest ${slot}: file must be at most 300 KB`);
  const bytes = readFileSync(file);
  const valid = /\.png$/i.test(path) ? bytes.subarray(0, 8).equals(Buffer.from([137,80,78,71,13,10,26,10])) : /\.webp$/i.test(path) ? bytes.toString("ascii",0,4) === "RIFF" && bytes.toString("ascii",8,12) === "WEBP" : /^\s*(?:<\?xml[^>]*>\s*)?<svg(?:\s|>)/i.test(bytes.toString("utf8"));
  if (!valid) throw Error(`Skin manifest ${slot}: file content does not match SVG, PNG or WebP type`);
 }
 return parsed.data;
}
