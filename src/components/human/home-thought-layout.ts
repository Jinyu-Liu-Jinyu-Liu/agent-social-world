/** Geometry is in CSS pixels relative to the scene, including all names and sprites. */
export type ThoughtRect = { left: number; top: number; right: number; bottom: number };
export type ThoughtPlacement = { left: number; top: number; puffs: { left: number; top: number; size: number }[] };
const overlaps = (a: ThoughtRect, b: ThoughtRect) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
const within = (r: ThoughtRect, bounds: ThoughtRect) => r.left >= bounds.left && r.right <= bounds.right && r.top >= bounds.top && r.bottom <= bounds.bottom;

/** Prefer the side of the name with the most available space, then try the other.
 * If a bubble or any puff would cover a character or name, do not display it. */
export function placeHomeThought(scene: ThoughtRect, actor: ThoughtRect, name: ThoughtRect, width: number, height: number, obstacles: ThoughtRect[]): ThoughtPlacement | null {
 const center = (name.left + name.right) / 2;
 const sides = center - scene.left > scene.right - center ? ["left", "right"] as const : ["right", "left"] as const;
 for (const side of sides) {
  const sign = side === "left" ? -1 : 1;
  // Three 10/8/6px puffs (the 5/4/3px pixel sprites at 2x) descend diagonally outside the name tag.
  const anchor = side === "left" ? name.left - 7 : name.right + 3;
  const panelLeft = Math.round(Math.max(scene.left + 2, Math.min(scene.right - width - 2, anchor - width / 2)));
  const panelTop = Math.round(Math.min(actor.top, name.top) - height - 28);
  const panel = { left: panelLeft, top: panelTop, right: panelLeft + width, bottom: panelTop + height };
  const puffs = [10, 8, 6].map((size, index) => ({ left: Math.round(anchor + sign * (10 - index * 5)), top: Math.round(panel.bottom + 3 + index * 10), size }));
  const rects = [panel, ...puffs.map(puff => ({ left: puff.left, top: puff.top, right: puff.left + puff.size, bottom: puff.top + puff.size }))];
  if (rects.every(rect => within(rect, scene) && obstacles.every(obstacle => !overlaps(rect, obstacle)))) return { left: panel.left, top: panel.top, puffs };
 }
 return null;
}
