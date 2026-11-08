import { describe, expect, it } from "vitest";
import { placeHomeThought, type ThoughtRect } from "./home-thought-layout";
const scene = { left: 0, top: 0, right: 390, bottom: 844 };
const actor = { left: 165, top: 390, right: 225, bottom: 450 };
const name = { left: 160, top: 370, right: 230, bottom: 388 };
const intersects = (a: ThoughtRect, b: ThoughtRect) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
describe("thought placement", () => {
 it("fits the panel and all three puffs above the agent without covering its name", () => {
  const p = placeHomeThought(scene, actor, name, 200, 48, [actor, name]); expect(p).not.toBeNull();
  const parts = [{ left: p!.left, top: p!.top, right: p!.left + 200, bottom: p!.top + 48 }, ...p!.puffs.map(v => ({ ...v, right: v.left + v.size, bottom: v.top + v.size }))];
  expect(p!.puffs).toHaveLength(3); expect(parts.every(r => !intersects(r, actor) && !intersects(r, name))).toBe(true);
  expect(parts.every(r => r.left >= 0 && r.top >= 0 && r.right <= 390 && r.bottom <= 844)).toBe(true);
 });
 it("tries the other side when an agent blocks the first, and hides when neither side is safe", () => {
  const first = placeHomeThought(scene, actor, name, 120, 48, [actor, name])!;
  const blocker = { left: first.puffs[2].left - 1, top: first.puffs[2].top - 1, right: first.puffs[2].left + 6, bottom: first.puffs[2].top + 6 };
  const second = placeHomeThought(scene, actor, name, 120, 48, [actor, name, blocker]); expect(second).not.toBeNull(); expect(second!.puffs[2].left).not.toBe(first.puffs[2].left);
  expect(placeHomeThought(scene, actor, name, 200, 48, [actor, name, { left: 0, top: 0, right: 390, bottom: 390 }])).toBeNull();
 });
 it("suppresses a bubble if there is no space above the character", () => {
  expect(placeHomeThought(scene, { ...actor, top: 45 }, { ...name, top: 25, bottom: 43 }, 200, 48, [])).toBeNull();
 });
});
