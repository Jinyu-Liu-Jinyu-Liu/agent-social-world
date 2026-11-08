import { describe, expect, it } from "vitest";
import { personalSpace, persistedSpace } from "./personal-space";
import { walkable } from "./world-scene";
import type { SceneActor } from "./world-scene";
import { placeFloorSlots } from "./scene-actors";

const actor = (n: number): SceneActor => ({ id:`agent-${n}`, name:`@frog-with-a-long-name-${n}`, species:"frog", scene:"plaza", pose:{x:48,y:78,z:0}, idle:false });
describe("personal space", () => {
 it("keeps twelve assigned place actors and their labels on the new foreground", () => {
  const actors = Array.from({ length: 12 }, (_, i) => ({ ...actor(i), scene: "school", visualSlot: i }));
  const slots = placeFloorSlots(actors);
  expect(slots.every(slot => slot.y >= 86 && slot.y <= 96)).toBe(true);
  for (const [i, a] of slots.entries()) for (const b of slots.slice(i + 1)) {
   const dx = Math.abs(a.x - b.x) * 10, dy = Math.abs(a.y - b.y) * 5.625;
   expect(dx >= (a.tag + b.tag) / 2 || dy >= 18).toBe(true);
  }
 });
 it("keeps twelve at the fountain on walkable ground", () => {
  const actors=Array.from({length:12},(_,i)=>actor(i));
  const slots=personalSpace(actors,1000,562.5,80,(_,x,y)=>walkable("plaza",x,y));
  expect(slots).toHaveLength(12);
  expect(slots.every(slot=>walkable("plaza",slot.x,slot.y))).toBe(true);
  for (const [width,height] of [[1200,675],[390,844],[390,220]]) {
   const boxes=slots.map(slot=>({x:slot.x*width/100,y:slot.y*height/100,body:slot.body*width/1000,tag:slot.tag*width/1000}));
   for (const [index,a] of boxes.entries()) for (const b of boxes.slice(index+1)) {
    const dx=Math.abs(a.x-b.x), dy=Math.abs(a.y-b.y);
    expect(dx >= (a.body+b.body)/2 || dy >= (a.body+b.body)/2).toBe(true);
    expect(dx >= (a.tag+b.tag)/2 || dy >= 18).toBe(true);
   }
  }
 });
 it("keeps persisted cells separated and unchanged for one to twelve agents", () => {
  const positions = Array.from({length:12},(_,index)=>persistedSpace(actor(index),index));
  for (let count=1; count<=12; count++) {
   expect(positions.slice(0,count)).toEqual(Array.from({length:count},(_,index)=>persistedSpace(actor(index),index)));
   for (const [index,a] of positions.slice(0,count).entries()) for (const b of positions.slice(index+1,count)) {
    const dx=Math.abs(a.x-b.x)*10, dy=Math.abs(a.y-b.y)*5.625;
    expect(dx >= a.cellWidth-.001 || dy >= a.cellHeight-.001).toBe(true);
   }
  }
 });
 it("places overflow crowds in additional non-overlapping scrollable rows", () => {
  const slots=Array.from({length:40},(_,index)=>persistedSpace(actor(index),index));
  expect(slots.some(slot=>slot.y>100)).toBe(true);
  for (const [index,a] of slots.entries()) for (const b of slots.slice(index+1)) {
   const dx=Math.abs(a.x-b.x)*10, dy=Math.abs(a.y-b.y)*5.625;
   expect(dx >= a.cellWidth-.001 || dy >= a.cellHeight-.001).toBe(true);
  }
 });
 for (const [width,height] of [[1200,675],[390,844],[200,133]]) {
  it(`separates bodies and labels for 1–12 agents at ${width}×${height}`, () => {
   for (let count=1; count<=12; count++) {
    const actors=Array.from({length:count},(_,i)=>actor(i));
    const slots=personalSpace(actors,width,height);
    expect(slots).toHaveLength(count);
    expect(personalSpace([...actors].reverse(),width,height)).toEqual(slots);
    expect(personalSpace(structuredClone(actors),width,height)).toEqual(slots);
    for (const [i,a] of slots.entries()) for (const b of slots.slice(i+1)) {
     const dx=Math.abs(a.x-b.x)*width/100, dy=Math.abs(a.y-b.y)*height/100;
     // Complete cells reserve space for the sprite, its one-line tag and padding.
     expect(dx >= a.cellWidth-0.001 || dy >= a.cellHeight-0.001).toBe(true);
    }
   }
  });
 }
});
