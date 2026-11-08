import { describe, expect, it } from "vitest";
import { personalSpace } from "./personal-space";
import type { SceneActor } from "./world-scene";

const actor = (n: number): SceneActor => ({ id:`agent-${n}`, name:`@frog-with-a-long-name-${n}`, species:"frog", scene:"plaza", pose:{x:48,y:78,z:0}, idle:false });
describe("personal space", () => {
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
